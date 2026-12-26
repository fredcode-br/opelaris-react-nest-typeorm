import { Injectable } from '@nestjs/common';
import {
  addDays,
  type CardRef,
  type CategoryRef,
  type HistoryEvent,
  nextOccurrence,
  type PersonRef,
  type Recurrence as RecurrenceDto,
  type RecurrenceCreateData,
  type RecurrenceDetail,
  type RecurrenceListQuery,
  type RecurrenceUpdateData,
  upcomingOccurrences,
} from '@opelaris/shared';
import { DataSource, type EntityManager } from 'typeorm';
import type { AuthContext } from '../../common/auth/auth-context.js';
import { CategoriesService } from './categories.service.js';
import { type CreditCard, Purchase, Recurrence } from './entities.js';
import { assertVersion, today } from './finance-dates.js';
import { FinanceErrors } from './finance-errors.js';
import { HistoryService } from './history.service.js';
import { InvoiceBook } from './invoice-book.service.js';
import { PeopleService } from './people.service.js';
import { ReceivablesService } from './receivables.service.js';
import { cardRefJson, categoryRefJson, personRefJson } from './sql.js';

/** Início no passado: no máximo um ano (evita lançar anos de cobranças por engano). */
const MAX_BACKFILL_DAYS = 366;

type Actor = Pick<AuthContext, 'workspaceId' | 'userId'>;

/**
 * Compras recorrentes no cartão (LR010, Q-27). Cada cobrança vira uma compra à vista comum na
 * data dela; antes disso só aparece na previsão e não ocupa o limite.
 *
 * Ordem de travas igual à das demais escritas de crédito: cartão, depois a recorrência.
 */
@Injectable()
export class RecurrencesService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly book: InvoiceBook,
    private readonly categories: CategoriesService,
    private readonly people: PeopleService,
    private readonly receivables: ReceivablesService,
    private readonly historyLog: HistoryService,
  ) {}

  async list(workspaceId: string, query: RecurrenceListQuery): Promise<RecurrenceDto[]> {
    return this.select(this.dataSource.manager, workspaceId, query);
  }

  async get(
    workspaceId: string,
    id: string,
    manager = this.dataSource.manager,
  ): Promise<RecurrenceDetail> {
    const [recurrence] = await this.select(manager, workspaceId, { id });
    if (!recurrence) throw FinanceErrors.notFound('Recorrência');
    const purchases = await manager.find(Purchase, {
      where: { recurrenceId: id, workspaceId },
      order: { occurrenceDate: 'DESC' },
      take: 24,
    });
    return {
      ...recurrence,
      purchases: purchases.map(({ id: purchaseId, date, totalCents, status }) => ({
        id: purchaseId,
        date,
        totalCents,
        status,
      })),
    };
  }

  /** RF095: cadastra e já lança as cobranças com data até hoje. */
  async create(ctx: AuthContext, data: RecurrenceCreateData): Promise<RecurrenceDetail> {
    if (data.startDate < addDays(today(), -MAX_BACKFILL_DAYS)) {
      throw FinanceErrors.recurrenceStartTooOld();
    }
    return this.dataSource.transaction(async (manager) => {
      const card = await this.book.lockCard(manager, ctx.workspaceId, data.cardId);
      if (card.archivedAt) throw FinanceErrors.cardArchived(card.name);
      await this.categories.assertUsable(manager, ctx.workspaceId, data.categoryId, 'expense');
      await this.people.assertUsable(manager, ctx.workspaceId, data.personId);
      if (data.personId) await this.receivables.assertAccount(manager, ctx.workspaceId);
      const { confirmOverLimit, ...fields } = data;
      const recurrence = await manager.save(
        manager.create(Recurrence, {
          ...fields,
          workspaceId: ctx.workspaceId,
          anchorDate: data.startDate,
          nextIndex: 0,
          nextDate: data.startDate,
          launchedCount: 0,
          status: 'active',
        }),
      );
      await this.historyLog.record(manager, ctx, 'recurrence', recurrence.id, 'created');
      await this.launchDue(manager, ctx, card, recurrence, {
        confirmOverLimit,
        // Q-18: ao cadastrar, cobrança em fatura já vencida conta como paga fora do Opelaris.
        settlePast: true,
      });
      return this.get(ctx.workspaceId, recurrence.id, manager);
    });
  }

  /** RF099 (futuras): muda só as próximas cobranças; a individual se edita na própria compra. */
  async update(
    ctx: AuthContext,
    id: string,
    data: RecurrenceUpdateData,
  ): Promise<RecurrenceDetail> {
    return this.dataSource.transaction(async (manager) => {
      const current = await this.load(manager, ctx.workspaceId, id);
      for (const cardId of [...new Set([current.cardId, data.cardId])].sort()) {
        await this.book.lockCard(manager, ctx.workspaceId, cardId);
      }
      const card = await this.book.lockCard(manager, ctx.workspaceId, data.cardId);
      const recurrence = await this.load(manager, ctx.workspaceId, id, true);
      // Mudou de cartão entre a leitura e a trava: outra edição passou na frente.
      if (recurrence.cardId !== current.cardId) throw FinanceErrors.versionConflict();
      assertVersion(recurrence.version, data.version);
      if (recurrence.status === 'ended') throw FinanceErrors.recurrenceEnded();
      if (card.archivedAt) throw FinanceErrors.cardArchived(card.name);
      if (data.categoryId !== recurrence.categoryId) {
        await this.categories.assertUsable(manager, ctx.workspaceId, data.categoryId, 'expense');
      }
      if (data.personId !== recurrence.personId) {
        await this.people.assertUsable(manager, ctx.workspaceId, data.personId);
        if (data.personId) await this.receivables.assertAccount(manager, ctx.workspaceId);
      }
      if (data.maxOccurrences !== null && data.maxOccurrences <= recurrence.launchedCount) {
        throw FinanceErrors.recurrenceCountTooLow(recurrence.launchedCount);
      }

      const { version: _version, confirmOverLimit, nextDate, ...fields } = data;
      const expected = this.nextFor(recurrence)?.date ?? null;
      const rescheduled = nextDate !== expected;
      if (rescheduled) {
        const last = await this.lastOccurrence(manager, id);
        if (nextDate < today() || (last !== null && nextDate <= last)) {
          throw FinanceErrors.recurrenceNextDateInvalid();
        }
      }
      const changes = this.historyLog.diff(recurrence, fields);
      if (rescheduled) changes.nextDate = { from: expected, to: nextDate };
      if (Object.keys(changes).length === 0) return this.get(ctx.workspaceId, id, manager);

      const restarted = rescheduled || fields.frequency !== recurrence.frequency;
      Object.assign(recurrence, fields);
      // Nova data ou frequência começa outra série; senão a âncora (ex.: dia 31) é mantida.
      if (restarted) {
        recurrence.anchorDate = nextDate;
        recurrence.nextIndex = 0;
        recurrence.nextDate = nextDate;
      }
      await manager.save(recurrence);
      await this.historyLog.record(manager, ctx, 'recurrence', id, 'updated', changes);
      if (recurrence.status === 'active') {
        await this.launchDue(manager, ctx, card, recurrence, {
          confirmOverLimit,
          settlePast: false,
        });
      }
      return this.get(ctx.workspaceId, id, manager);
    });
  }

  /** RF100: nada é lançado enquanto pausada; as compras já feitas ficam. */
  pause(ctx: AuthContext, id: string): Promise<RecurrenceDetail> {
    return this.change(ctx, id, async (manager, _card, recurrence) => {
      if (recurrence.status !== 'active') throw FinanceErrors.recurrenceEnded();
      recurrence.status = 'paused';
      await manager.save(recurrence);
      await this.historyLog.record(manager, ctx, 'recurrence', id, 'paused');
    });
  }

  /** Retoma da próxima data em diante: o que caiu na pausa não é lançado. */
  resume(ctx: AuthContext, id: string): Promise<RecurrenceDetail> {
    return this.change(ctx, id, async (manager, card, recurrence) => {
      if (recurrence.status === 'ended') throw FinanceErrors.recurrenceEnded();
      if (recurrence.status === 'active') return;
      if (card.archivedAt) throw FinanceErrors.cardArchived(card.name);
      const next = this.nextFor(recurrence);
      recurrence.nextIndex = next?.index ?? recurrence.nextIndex;
      recurrence.nextDate = next?.date ?? null;
      recurrence.status = next ? 'active' : 'ended';
      await manager.save(recurrence);
      await this.historyLog.record(manager, ctx, 'recurrence', id, 'resumed');
      if (next) {
        await this.launchDue(manager, ctx, card, recurrence, {
          confirmOverLimit: true,
          settlePast: false,
        });
      }
    });
  }

  /** RF100: encerra de vez, preservando as compras lançadas. */
  end(ctx: AuthContext, id: string): Promise<RecurrenceDetail> {
    return this.change(ctx, id, async (manager, _card, recurrence) => {
      if (recurrence.status === 'ended') return;
      recurrence.status = 'ended';
      recurrence.nextDate = null;
      await manager.save(recurrence);
      await this.historyLog.record(manager, ctx, 'recurrence', id, 'ended');
    });
  }

  history(ctx: AuthContext, id: string): Promise<HistoryEvent[]> {
    return this.dataSource.transaction(async (manager) => {
      await this.load(manager, ctx.workspaceId, id);
      return this.historyLog.list(manager, ctx.workspaceId, 'recurrence', id);
    });
  }

  /**
   * RF098: lança as cobranças vencidas do ambiente. Chamado no primeiro acesso do dia
   * (`RecurrenceSyncInterceptor`); repetir não duplica (trava + chave única, RN012).
   */
  async launchWorkspace(actor: Actor): Promise<void> {
    const due: { id: string; card_id: string }[] = await this.dataSource.query(
      `SELECT id, card_id FROM recurrences
        WHERE workspace_id = $1 AND status = 'active' AND next_date <= $2
        ORDER BY next_date, id`,
      [actor.workspaceId, today()],
    );
    for (const row of due) {
      await this.dataSource.transaction(async (manager) => {
        const card = await this.book.lockCard(manager, actor.workspaceId, row.card_id);
        const recurrence = await this.load(manager, actor.workspaceId, row.id, true);
        if (recurrence.status !== 'active' || recurrence.cardId !== card.id) return;
        await this.launchDue(manager, actor, card, recurrence, {
          confirmOverLimit: true,
          settlePast: false,
        });
      });
    }
  }

  /** RF102: cobranças futuras (depois de hoje) das recorrências ativas, para a previsão. */
  async forecast(
    manager: EntityManager,
    cardIds: string[],
    until: string,
  ): Promise<{ cardId: string; date: string; amountCents: number }[]> {
    if (cardIds.length === 0) return [];
    const active = await manager
      .createQueryBuilder(Recurrence, 'r')
      .where("r.status = 'active' AND r.cardId IN (:...cardIds)", { cardIds })
      .getMany();
    const from = addDays(today(), 1);
    return active.flatMap((recurrence) =>
      upcomingOccurrences(recurrence, until, from).map(({ date }) => ({
        cardId: recurrence.cardId,
        date,
        amountCents: recurrence.amountCents,
      })),
    );
  }

  /** Lança as cobranças com data até hoje e avança a série. Exige cartão e recorrência travados. */
  private async launchDue(
    manager: EntityManager,
    actor: Actor,
    card: CreditCard,
    recurrence: Recurrence,
    options: { confirmOverLimit: boolean; settlePast: boolean },
  ): Promise<void> {
    const now = today();
    const due = upcomingOccurrences(recurrence, now);
    if (due.length > 0) {
      const segments = await this.book.segments(manager, card.id);
      const launches = due.map(({ index, date }) => {
        const invoice = this.book.scheduleFor(segments, date, 1)[0];
        const paidOutside = options.settlePast && invoice && invoice.dueDate < now ? 1 : 0;
        return { index, date, paidOutside };
      });
      await this.book.assertLimit(
        manager,
        card,
        launches.filter((item) => item.paidOutside === 0).length * recurrence.amountCents,
        options.confirmOverLimit,
      );
      for (const { date, paidOutside } of launches) {
        const purchase = await manager.save(
          manager.create(Purchase, {
            workspaceId: recurrence.workspaceId,
            cardId: card.id,
            categoryId: recurrence.categoryId,
            description: recurrence.description,
            totalCents: recurrence.amountCents,
            date,
            installments: 1,
            paidOutsideCount: paidOutside,
            notes: recurrence.notes,
            personId: recurrence.personId,
            status: 'active',
            canceledAt: null,
            recurrenceId: recurrence.id,
            occurrenceDate: date,
          }),
        );
        await this.book.placeInstallments(
          manager,
          card,
          segments,
          purchase,
          [recurrence.amountCents],
          paidOutside,
        );
        await this.historyLog.record(
          manager,
          actor,
          'purchase',
          purchase.id,
          'recurrence_launched',
        );
      }
      await this.receivables.sync(manager, actor, card.id);
      recurrence.launchedCount += due.length;
      recurrence.nextIndex = (due.at(-1)?.index ?? recurrence.nextIndex) + 1;
    }
    const next = nextOccurrence(recurrence);
    recurrence.nextDate = next?.date ?? null;
    if (!next) recurrence.status = 'ended';
    await manager.save(recurrence);
    if (!next) {
      await this.historyLog.record(manager, actor, 'recurrence', recurrence.id, 'completed');
    }
  }

  /** Próxima cobrança; pausada, conta de hoje em diante. */
  private nextFor(recurrence: Recurrence): { index: number; date: string } | null {
    if (recurrence.status === 'ended') return null;
    return nextOccurrence(recurrence, recurrence.status === 'paused' ? today() : null);
  }

  private async change(
    ctx: AuthContext,
    id: string,
    work: (manager: EntityManager, card: CreditCard, recurrence: Recurrence) => Promise<void>,
  ): Promise<RecurrenceDetail> {
    return this.dataSource.transaction(async (manager) => {
      const { cardId } = await this.load(manager, ctx.workspaceId, id);
      const card = await this.book.lockCard(manager, ctx.workspaceId, cardId);
      const recurrence = await this.load(manager, ctx.workspaceId, id, true);
      if (recurrence.cardId !== cardId) throw FinanceErrors.versionConflict();
      await work(manager, card, recurrence);
      return this.get(ctx.workspaceId, id, manager);
    });
  }

  private async load(
    manager: EntityManager,
    workspaceId: string,
    id: string,
    lock = false,
  ): Promise<Recurrence> {
    const recurrence = await manager.findOne(Recurrence, {
      where: { id, workspaceId },
      ...(lock ? { lock: { mode: 'pessimistic_write' as const } } : {}),
    });
    if (!recurrence) throw FinanceErrors.notFound('Recorrência');
    return recurrence;
  }

  private async lastOccurrence(manager: EntityManager, id: string): Promise<string | null> {
    const [row]: { last: string | null }[] = await manager.query(
      'SELECT MAX(occurrence_date) AS last FROM purchases WHERE recurrence_id = $1',
      [id],
    );
    return row?.last ?? null;
  }

  private async select(
    manager: EntityManager,
    workspaceId: string,
    filters: RecurrenceListQuery & { id?: string },
  ): Promise<RecurrenceDto[]> {
    const refs: {
      id: string;
      card: CardRef;
      category: CategoryRef;
      person: PersonRef | null;
    }[] = await manager.query(
      `SELECT r.id, ${cardRefJson('cc')} AS card, ${categoryRefJson('c', 'pc')} AS category,
              ${personRefJson('pe')} AS person
         FROM recurrences r
         JOIN credit_cards cc ON cc.id = r.card_id
         JOIN categories c ON c.id = r.category_id
         LEFT JOIN categories pc ON pc.id = c.parent_id
         LEFT JOIN people pe ON pe.id = r.person_id
        WHERE r.workspace_id = $1 AND ($2::uuid IS NULL OR r.id = $2)
          AND ($3::uuid IS NULL OR r.card_id = $3) AND ($4::varchar IS NULL OR r.status = $4)
        ORDER BY r.next_date NULLS LAST, lower(r.description), r.id`,
      [workspaceId, filters.id ?? null, filters.cardId ?? null, filters.status ?? null],
    );
    if (refs.length === 0) return [];
    const rows = await manager
      .createQueryBuilder(Recurrence, 'r')
      .where('r.id IN (:...ids)', { ids: refs.map((ref) => ref.id) })
      .getMany();
    const byId = new Map(rows.map((row) => [row.id, row]));
    return refs.flatMap(({ id, card, category, person }) => {
      const row = byId.get(id);
      if (!row) return [];
      return [
        {
          id,
          card,
          category,
          person,
          description: row.description,
          amountCents: row.amountCents,
          frequency: row.frequency,
          startDate: row.startDate,
          nextDate: this.nextFor(row)?.date ?? null,
          endDate: row.endDate,
          maxOccurrences: row.maxOccurrences,
          launchedCount: row.launchedCount,
          notes: row.notes,
          status: row.status,
          version: row.version,
        },
      ];
    });
  }
}
