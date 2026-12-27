import { Injectable } from '@nestjs/common';
import {
  type AccountRef,
  addDays,
  type CardRef,
  type CategoryRef,
  type HistoryEvent,
  dateWithClampedDay,
  nextOccurrence,
  occurrenceDate,
  shiftYearMonth,
  type PersonRef,
  type Recurrence as RecurrenceDto,
  type RecurrenceCreateData,
  type RecurrenceDetail,
  type RecurrenceListQuery,
  type RecurrenceUpdateData,
  upcomingOccurrences,
} from '@opelaris/shared';
import { DataSource, type EntityManager, In } from 'typeorm';
import type { AuthContext } from '../../common/auth/auth-context.js';
import { CategoriesService } from './categories.service.js';
import { Account, type CreditCard, Purchase, Recurrence, Transaction } from './entities.js';
import { assertActive, assertEffectiveDate, assertVersion, today } from './finance-dates.js';
import { FinanceErrors } from './finance-errors.js';
import { HistoryService } from './history.service.js';
import { InvoiceBook } from './invoice-book.service.js';
import { toCents } from './money.js';
import { PeopleService } from './people.service.js';
import { ReceivablesService } from './receivables.service.js';
import { accountRefJson, cardRefJson, categoryRefJson, personRefJson } from './sql.js';
import { TransactionsService } from './transactions.service.js';

/** Início no passado: no máximo um ano (evita lançar anos de cobranças por engano). */
const MAX_BACKFILL_DAYS = 366;

/** Conta: até onde os próximos lançamentos já ficam criados (Q-34). */
function accountHorizon(monthsAhead: number): string {
  const [year = 0, month = 1, day = 1] = today().split('-').map(Number);
  const target = shiftYearMonth({ year, month }, monthsAhead);
  return dateWithClampedDay(target.year, target.month, day);
}

type Actor = Pick<AuthContext, 'workspaceId' | 'userId'>;

/** Onde a recorrência lança: num cartão (compra) ou numa conta (receita ou despesa). */
type Target = { card: CreditCard; account: null } | { card: null; account: Account };
type TargetIds = Pick<Recurrence, 'cardId' | 'accountId'>;

interface LaunchOptions {
  confirmOverLimit?: boolean;
  /** No cadastro, o que já venceu conta como pago (Q-18 no cartão; opção do usuário na conta). */
  settlePast?: boolean;
  /** Lançamentos à frente que a edição reaproveita, em ordem, em vez de criar outros. */
  ahead?: Ahead | null;
}

/** Lançamentos à frente ainda intocados e o trecho da série que eles ocupam. */
interface Ahead {
  transactions: Transaction[];
  /**
   * Posições do trecho, a partir da primeira, que não são deles: o usuário mudou, pagou ou
   * excluiu aquela vez, e ela não deve ser lançada de novo.
   */
  handled: Set<number>;
  /** Quantas das posições acima foram excluídas pelo usuário. */
  deleted: number;
}

/** Campos que o lançamento herda da recorrência. */
const INHERITED = {
  description: 'description',
  amountCents: 'amount_cents',
  categoryId: 'category_id',
  accountId: 'account_id',
  personId: 'person_id',
  notes: 'notes',
} as const;

/**
 * Lançamento `t` da recorrência `r` criado à frente e ainda intocado: em aberto, sem pagamento e
 * igual à recorrência. Se o usuário mexeu nele, a edição das próximas não o altera (RF099).
 */
const UNTOUCHED_AHEAD = (todayParam: string) => `t.occurrence_date > ${todayParam}
  AND t.status = 'pending' AND t.date = t.occurrence_date AND t.due_date = t.occurrence_date
  AND ${Object.values(INHERITED)
    .map((column) => `t.${column} IS NOT DISTINCT FROM r.${column}`)
    .join(' AND ')}
  AND NOT EXISTS (SELECT 1 FROM settlements s WHERE s.transaction_id = t.id)`;

/**
 * Recorrências (LR010). No cartão (Q-27), cada cobrança vira uma compra à vista na data dela;
 * antes disso só aparece na previsão e não ocupa o limite. Na conta (Q-33), cada data vira um
 * lançamento pendente, e os dos próximos meses (12, se o usuário não mudar) são criados logo (Q-34).
 *
 * Ordem de travas igual à das demais escritas: cartão ou conta, recorrência, lançamento.
 */
@Injectable()
export class RecurrencesService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly book: InvoiceBook,
    private readonly categories: CategoriesService,
    private readonly people: PeopleService,
    private readonly receivables: ReceivablesService,
    private readonly transactions: TransactionsService,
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
    // As datas mais próximas de hoje: com um ano à frente, as mais novas esconderiam as vencidas.
    const transactions: {
      id: string;
      due_date: string;
      amount_cents: string;
      status: Transaction['status'];
    }[] = await manager.query(
      `SELECT * FROM (
         SELECT id, due_date, amount_cents, status, occurrence_date FROM transactions
          WHERE recurrence_id = $1 AND workspace_id = $2
          ORDER BY abs(occurrence_date - $3::date), occurrence_date LIMIT 24) nearest
        ORDER BY occurrence_date DESC`,
      [id, workspaceId, today()],
    );
    return {
      ...recurrence,
      purchases: purchases.map(({ id: purchaseId, date, totalCents, status }) => ({
        id: purchaseId,
        date,
        totalCents,
        status,
      })),
      transactions: transactions.map((row) => ({
        id: row.id,
        dueDate: row.due_date,
        amountCents: toCents(row.amount_cents),
        status: row.status,
      })),
    };
  }

  /** RF095: cadastra e já lança as datas até hoje; na conta, também os próximos meses. */
  async create(ctx: AuthContext, data: RecurrenceCreateData): Promise<RecurrenceDetail> {
    if (data.startDate < addDays(today(), -MAX_BACKFILL_DAYS)) {
      throw FinanceErrors.recurrenceStartTooOld();
    }
    return this.dataSource.transaction(async (manager) => {
      const target = await this.lockTarget(manager, ctx.workspaceId, data);
      this.assertTargetActive(target);
      const { confirmOverLimit, pastSettled, ...fields } = data;
      if (target.account && pastSettled && data.startDate <= today()) {
        assertEffectiveDate(data.startDate, target.account, 'startDate');
      }
      await this.categories.assertUsable(manager, ctx.workspaceId, data.categoryId, data.type);
      await this.assertPerson(manager, ctx.workspaceId, data);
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
      await this.launchDue(manager, ctx, target, recurrence, {
        confirmOverLimit,
        // Q-18: ao cadastrar, cobrança em fatura já vencida conta como paga fora do Opelaris.
        settlePast: target.card ? true : pastSettled,
      });
      return this.get(ctx.workspaceId, recurrence.id, manager);
    });
  }

  /** RF099 (futuras): muda só as próximas; a individual se edita no próprio lançamento ou compra. */
  async update(
    ctx: AuthContext,
    id: string,
    data: RecurrenceUpdateData,
  ): Promise<RecurrenceDetail> {
    return this.dataSource.transaction(async (manager) => {
      const current = await this.load(manager, ctx.workspaceId, id);
      if ((current.cardId === null) !== (data.cardId === null)) {
        throw FinanceErrors.recurrenceTargetFixed();
      }
      const targets: TargetIds[] = [current, data];
      targets.sort((a, b) => this.targetId(a).localeCompare(this.targetId(b)));
      for (const ids of targets) await this.lockTarget(manager, ctx.workspaceId, ids);
      const target = await this.lockTarget(manager, ctx.workspaceId, data);
      const recurrence = await this.load(manager, ctx.workspaceId, id, true);
      // Mudou de cartão ou conta entre a leitura e a trava: outra edição passou na frente.
      if (this.targetId(recurrence) !== this.targetId(current)) {
        throw FinanceErrors.versionConflict();
      }
      assertVersion(recurrence.version, data.version);
      if (recurrence.status === 'ended') throw FinanceErrors.recurrenceEnded();
      this.assertTargetActive(target);
      if (data.categoryId !== recurrence.categoryId) {
        await this.categories.assertUsable(
          manager,
          ctx.workspaceId,
          data.categoryId,
          recurrence.type,
        );
      }
      if (data.personId !== recurrence.personId) {
        await this.assertPerson(manager, ctx.workspaceId, data);
      }
      const ahead = await this.rewind(manager, recurrence);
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
        await this.launchDue(manager, ctx, target, recurrence, { confirmOverLimit, ahead });
      }
      return this.get(ctx.workspaceId, id, manager);
    });
  }

  /** RF100: nada é lançado enquanto pausada; o que já venceu fica. */
  pause(ctx: AuthContext, id: string): Promise<RecurrenceDetail> {
    return this.change(ctx, id, async (manager, _target, recurrence) => {
      if (recurrence.status !== 'active') throw FinanceErrors.recurrenceEnded();
      await this.withdraw(manager, ctx, recurrence);
      recurrence.status = 'paused';
      await manager.save(recurrence);
      await this.historyLog.record(manager, ctx, 'recurrence', id, 'paused');
    });
  }

  /** Retoma da próxima data em diante: o que caiu na pausa não é lançado. */
  resume(ctx: AuthContext, id: string): Promise<RecurrenceDetail> {
    return this.change(ctx, id, async (manager, target, recurrence) => {
      if (recurrence.status === 'ended') throw FinanceErrors.recurrenceEnded();
      if (recurrence.status === 'active') return;
      this.assertTargetActive(target);
      const next = this.nextFor(recurrence);
      recurrence.nextIndex = next?.index ?? recurrence.nextIndex;
      recurrence.nextDate = next?.date ?? null;
      recurrence.status = next ? 'active' : 'ended';
      await manager.save(recurrence);
      await this.historyLog.record(manager, ctx, 'recurrence', id, 'resumed');
      if (next) {
        await this.launchDue(manager, ctx, target, recurrence, { confirmOverLimit: true });
      }
    });
  }

  /** RF100: encerra de vez, preservando o que já venceu ou foi mudado pelo usuário. */
  end(ctx: AuthContext, id: string): Promise<RecurrenceDetail> {
    return this.change(ctx, id, async (manager, _target, recurrence) => {
      if (recurrence.status === 'ended') return;
      await this.withdraw(manager, ctx, recurrence);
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
   * RF098: lança o que venceu e completa os meses à frente nas contas. Chamado no primeiro acesso do dia
   * (`RecurrenceSyncInterceptor`); repetir não duplica (trava + chave única, RN012).
   */
  async launchWorkspace(actor: Actor): Promise<void> {
    const due: { id: string; card_id: string | null; account_id: string | null }[] =
      await this.dataSource.query(
        `SELECT r.id, r.card_id, r.account_id FROM recurrences r
        WHERE r.workspace_id = $1 AND r.status = 'active'
          AND (r.next_date <= CASE WHEN r.account_id IS NULL THEN $2::date ELSE ($2::date + make_interval(months => r.months_ahead))::date END
               OR (r.account_id IS NOT NULL AND NOT EXISTS (
                SELECT 1 FROM transactions t
                 WHERE t.recurrence_id = r.id AND t.occurrence_date > $2::date)))
        ORDER BY r.next_date, r.id`,
        [actor.workspaceId, today()],
      );
    for (const row of due) {
      await this.dataSource.transaction(async (manager) => {
        const ids = { cardId: row.card_id, accountId: row.account_id };
        const target = await this.lockTarget(manager, actor.workspaceId, ids);
        const recurrence = await this.load(manager, actor.workspaceId, row.id, true);
        if (recurrence.status !== 'active') return;
        if (this.targetId(recurrence) !== this.targetId(ids)) return;
        await this.launchDue(manager, actor, target, recurrence, { confirmOverLimit: true });
      });
    }
  }

  /** RF102: cobranças futuras (depois de hoje) nos cartões, para a previsão. As das contas já estão lançadas. */
  async forecastCards(
    manager: EntityManager,
    cardIds: string[],
    until: string,
  ): Promise<{ cardId: string; date: string; amountCents: number }[]> {
    const active = await manager.findBy(Recurrence, { status: 'active', cardId: In(cardIds) });
    return active.flatMap((recurrence) =>
      upcomingOccurrences(recurrence, until, addDays(today(), 1)).map(({ date }) => ({
        cardId: recurrence.cardId as string,
        date,
        amountCents: recurrence.amountCents,
      })),
    );
  }

  /** Lança o que falta e avança a série. Exige o destino e a recorrência travados. */
  private async launchDue(
    manager: EntityManager,
    actor: Actor,
    target: Target,
    recurrence: Recurrence,
    options: LaunchOptions,
  ): Promise<void> {
    // Na conta, a série só termina depois da última data: até lá, dá para editar e encerrar.
    let pending = false;
    if (target.card) {
      const launched = await this.launchPurchases(manager, actor, target.card, recurrence, options);
      recurrence.launchedCount += launched.length;
      recurrence.nextIndex = (launched.at(-1)?.index ?? recurrence.nextIndex - 1) + 1;
    } else {
      pending = await this.launchTransactions(manager, actor, target.account, recurrence, options);
    }
    const next = nextOccurrence(recurrence);
    recurrence.nextDate = next?.date ?? null;
    const ended = !next && !pending;
    if (ended) recurrence.status = 'ended';
    await manager.save(recurrence);
    if (ended) {
      await this.historyLog.record(manager, actor, 'recurrence', recurrence.id, 'completed');
    }
  }

  /** Cartão: as cobranças com data até hoje viram compras à vista. */
  private async launchPurchases(
    manager: EntityManager,
    actor: Actor,
    card: CreditCard,
    recurrence: Recurrence,
    { confirmOverLimit = false, settlePast = false }: LaunchOptions,
  ): Promise<{ index: number }[]> {
    const now = today();
    const due = upcomingOccurrences(recurrence, now);
    if (due.length === 0) return due;
    const segments = await this.book.segments(manager, card.id);
    const launches = due.map(({ date }) => {
      const invoice = this.book.scheduleFor(segments, date, 1)[0];
      const paidOutside = settlePast && invoice && invoice.dueDate < now ? 1 : 0;
      return { date, paidOutside };
    });
    await this.book.assertLimit(
      manager,
      card,
      launches.filter((item) => item.paidOutside === 0).length * recurrence.amountCents,
      confirmOverLimit,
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
      await this.historyLog.record(manager, actor, 'purchase', purchase.id, 'recurrence_launched');
    }
    await this.receivables.sync(manager, actor, card.id);
    return due;
  }

  /**
   * Conta: lançamentos pendentes das datas até hoje e dos próximos `monthsAhead` meses, e sempre de pelo
   * menos uma data à frente. Avança a série e diz se sobrou algum lançamento depois de hoje.
   */
  private async launchTransactions(
    manager: EntityManager,
    actor: Actor,
    account: Account,
    recurrence: Recurrence,
    { settlePast = false, ahead = null }: LaunchOptions,
  ): Promise<boolean> {
    const now = today();
    const horizon = accountHorizon(recurrence.monthsAhead);
    const reusable = [...(ahead?.transactions ?? [])];
    if (reusable.length > 0) {
      // Solta as datas antigas: ao mudar o dia, uma nova pode coincidir com a de outro lançamento.
      await manager.update(
        Transaction,
        { id: In(reusable.map((item) => item.id)) },
        { recurrenceId: null, occurrenceDate: null },
      );
    }
    const taken = await this.occurrences(manager, recurrence.id);
    let pending = [...taken].some((date) => date > now);
    const inherited = Object.fromEntries(
      Object.keys(INHERITED).map((field) => [field, recurrence[field as keyof typeof INHERITED]]),
    ) as Pick<Transaction, keyof typeof INHERITED>;
    const start = recurrence.nextIndex;
    for (; ; recurrence.nextIndex += 1) {
      const { anchorDate, frequency, nextIndex, endDate, maxOccurrences } = recurrence;
      const date = occurrenceDate(anchorDate, frequency, nextIndex);
      if (endDate !== null && date > endDate) break;
      if (date > horizon && pending) break;
      if (ahead?.handled.has(nextIndex - start) || taken.has(date)) continue;
      if (maxOccurrences !== null && recurrence.launchedCount >= maxOccurrences) break;

      const fields = { ...inherited, date, dueDate: date };
      const link = { recurrenceId: recurrence.id, occurrenceDate: date };
      const reused = reusable.shift();
      if (reused) {
        await manager.update(Transaction, reused.id, link);
        Object.assign(reused, link);
        await this.transactions.applyChanges(manager, actor, reused, fields);
      } else {
        const transaction = await manager.save(
          manager.create(Transaction, {
            ...fields,
            ...link,
            workspaceId: recurrence.workspaceId,
            type: recurrence.type,
            status: 'pending',
            transferId: null,
          }),
        );
        await this.historyLog.record(
          manager,
          actor,
          'transaction',
          transaction.id,
          'recurrence_launched',
        );
        if (settlePast && date <= now) {
          await this.transactions.addSettlement(
            manager,
            actor,
            transaction,
            account,
            transaction.amountCents,
            date,
          );
        }
      }
      recurrence.launchedCount += 1;
      if (date > now) pending = true;
    }
    // Sobras de um término antecipado ou de uma frequência menor.
    await this.discard(manager, actor, reusable);
    return pending;
  }

  /**
   * Devolve a série ao ponto anterior aos lançamentos à frente ainda intocados, para que editar,
   * pausar ou encerrar também valha para eles. Não grava nada.
   */
  private async rewind(manager: EntityManager, recurrence: Recurrence): Promise<Ahead | null> {
    if (!recurrence.accountId) return null;
    const now = today();
    // Trava antes de conferir: um pagamento simultâneo termina primeiro e é visto abaixo.
    await manager.query(
      `SELECT id FROM transactions WHERE recurrence_id = $1 AND occurrence_date > $2
        ORDER BY occurrence_date FOR UPDATE`,
      [recurrence.id, now],
    );
    const rows: { id: string }[] = await manager.query(
      `SELECT t.id FROM transactions t JOIN recurrences r ON r.id = t.recurrence_id
        WHERE r.id = $1 AND ${UNTOUCHED_AHEAD('$2')}`,
      [recurrence.id, now],
    );
    const transactions = await manager.find(Transaction, {
      where: { id: In(rows.map((row) => row.id)), workspaceId: recurrence.workspaceId },
      order: { occurrenceDate: 'ASC' },
    });
    const first = transactions[0]?.occurrenceDate;
    if (!first) return null;

    const dateAt = (index: number) =>
      occurrenceDate(recurrence.anchorDate, recurrence.frequency, index);
    let start = 0;
    while (dateAt(start) < first) start += 1;
    const untouched = new Set(transactions.map((item) => item.occurrenceDate));
    const launched = await this.occurrences(manager, recurrence.id);
    const handled = new Set<number>();
    let deleted = 0;
    for (let index = start; index < recurrence.nextIndex; index += 1) {
      const date = dateAt(index);
      if (untouched.has(date)) continue;
      handled.add(index - start);
      if (!launched.has(date)) deleted += 1;
    }
    recurrence.launchedCount -= transactions.length;
    recurrence.nextIndex = start;
    recurrence.nextDate = first;
    return { transactions, handled, deleted };
  }

  /** Pausa e encerramento: os próximos lançamentos intocados deixam de existir. */
  private async withdraw(
    manager: EntityManager,
    actor: Actor,
    recurrence: Recurrence,
  ): Promise<void> {
    const ahead = await this.rewind(manager, recurrence);
    if (!ahead) return;
    // Ao retomar, a série recomeça deste ponto: as vezes excluídas voltam a contar.
    recurrence.launchedCount -= ahead.deleted;
    await this.discard(manager, actor, ahead.transactions);
  }

  private async discard(
    manager: EntityManager,
    actor: Actor,
    transactions: Transaction[],
  ): Promise<void> {
    for (const transaction of transactions) {
      await this.transactions.removeLocked(manager, transaction);
      await this.historyLog.record(manager, actor, 'transaction', transaction.id, 'deleted', {
        description: transaction.description,
        amountCents: transaction.amountCents,
      });
    }
  }

  private targetId({ cardId, accountId }: TargetIds): string {
    return cardId ?? accountId ?? '';
  }

  private async lockTarget(
    manager: EntityManager,
    workspaceId: string,
    { cardId, accountId }: TargetIds,
  ): Promise<Target> {
    if (cardId) {
      return { card: await this.book.lockCard(manager, workspaceId, cardId), account: null };
    }
    // Sem travar a chave: quem paga um lançamento referencia a conta e não pode ficar esperando.
    const account = await manager.findOne(Account, {
      where: { id: accountId ?? '', workspaceId },
      lock: { mode: 'for_no_key_update' },
    });
    if (!account) throw FinanceErrors.notFound('Conta');
    return { card: null, account };
  }

  private assertTargetActive({ card, account }: Target): void {
    if (account) assertActive(account, 'accountId');
    else if (card.archivedAt) throw FinanceErrors.cardArchived(card.name);
  }

  private async assertPerson(
    manager: EntityManager,
    workspaceId: string,
    { personId, cardId }: Pick<Recurrence, 'personId' | 'cardId'>,
  ): Promise<void> {
    await this.people.assertUsable(manager, workspaceId, personId);
    // No cartão, a pessoa gera uma receita a receber, que precisa de uma conta (Q-32).
    if (personId && cardId) await this.receivables.assertAccount(manager, workspaceId);
  }

  /** Próxima data; pausada, conta de hoje em diante. */
  private nextFor(recurrence: Recurrence): { index: number; date: string } | null {
    if (recurrence.status === 'ended') return null;
    return nextOccurrence(recurrence, recurrence.status === 'paused' ? today() : null);
  }

  private async change(
    ctx: AuthContext,
    id: string,
    work: (manager: EntityManager, target: Target, recurrence: Recurrence) => Promise<void>,
  ): Promise<RecurrenceDetail> {
    return this.dataSource.transaction(async (manager) => {
      const current = await this.load(manager, ctx.workspaceId, id);
      const target = await this.lockTarget(manager, ctx.workspaceId, current);
      const recurrence = await this.load(manager, ctx.workspaceId, id, true);
      if (this.targetId(recurrence) !== this.targetId(current)) {
        throw FinanceErrors.versionConflict();
      }
      await work(manager, target, recurrence);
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

  /** Última data já lançada, até hoje: a próxima não pode voltar para trás dela. */
  private async lastOccurrence(manager: EntityManager, id: string): Promise<string | null> {
    const [row]: { last: string | null }[] = await manager.query(
      `SELECT MAX(occurrence_date) AS last FROM (
         SELECT occurrence_date FROM purchases WHERE recurrence_id = $1
         UNION ALL
         SELECT occurrence_date FROM transactions
          WHERE recurrence_id = $1 AND occurrence_date <= $2) launched`,
      [id, today()],
    );
    return row?.last ?? null;
  }

  /** Datas da série que já têm lançamento na conta. */
  private async occurrences(manager: EntityManager, id: string): Promise<Set<string>> {
    const rows: { date: string }[] = await manager.query(
      'SELECT occurrence_date AS date FROM transactions WHERE recurrence_id = $1',
      [id],
    );
    return new Set(rows.map((row) => row.date));
  }

  private async select(
    manager: EntityManager,
    workspaceId: string,
    filters: RecurrenceListQuery & { id?: string },
  ): Promise<RecurrenceDto[]> {
    const refs: {
      id: string;
      card: CardRef | null;
      account: AccountRef | null;
      ahead_date: string | null;
      category: CategoryRef;
      person: PersonRef | null;
    }[] = await manager.query(
      `SELECT r.id, CASE WHEN cc.id IS NULL THEN NULL ELSE ${cardRefJson('cc')} END AS card,
              CASE WHEN a.id IS NULL THEN NULL ELSE ${accountRefJson('a')} END AS account,
              (SELECT MIN(t.occurrence_date) FROM transactions t
                WHERE t.recurrence_id = r.id AND ${UNTOUCHED_AHEAD('$6')}) AS ahead_date,
              ${categoryRefJson('c', 'pc')} AS category,
              ${personRefJson('pe')} AS person
         FROM recurrences r
         LEFT JOIN credit_cards cc ON cc.id = r.card_id
         LEFT JOIN accounts a ON a.id = r.account_id
         JOIN categories c ON c.id = r.category_id
         LEFT JOIN categories pc ON pc.id = c.parent_id
         LEFT JOIN people pe ON pe.id = r.person_id
        WHERE r.workspace_id = $1 AND ($2::uuid IS NULL OR r.id = $2)
          AND ($3::uuid IS NULL OR r.card_id = $3) AND ($4::varchar IS NULL OR r.status = $4)
          AND ($5::uuid IS NULL OR r.account_id = $5)
        ORDER BY r.next_date NULLS LAST, lower(r.description), r.id`,
      [
        workspaceId,
        filters.id ?? null,
        filters.cardId ?? null,
        filters.status ?? null,
        filters.accountId ?? null,
        today(),
      ],
    );
    if (refs.length === 0) return [];
    const rows = await manager
      .createQueryBuilder(Recurrence, 'r')
      .where('r.id IN (:...ids)', { ids: refs.map((ref) => ref.id) })
      .getMany();
    const byId = new Map(rows.map((row) => [row.id, row]));
    return refs.flatMap(({ id, card, account, category, person, ahead_date: aheadDate }) => {
      const row = byId.get(id);
      if (!row) return [];
      return [
        {
          id,
          type: row.type,
          card,
          account,
          category,
          person,
          description: row.description,
          amountCents: row.amountCents,
          frequency: row.frequency,
          startDate: row.startDate,
          nextDate: (row.status === 'ended' ? null : aheadDate) ?? this.nextFor(row)?.date ?? null,
          endDate: row.endDate,
          maxOccurrences: row.maxOccurrences,
          launchedCount: row.launchedCount,
          monthsAhead: row.monthsAhead,
          notes: row.notes,
          status: row.status,
          version: row.version,
        },
      ];
    });
  }
}
