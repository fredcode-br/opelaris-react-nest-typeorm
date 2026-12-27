import { Inject, Injectable } from '@nestjs/common';
import type {
  Person as PersonDto,
  PersonCreateData,
  PersonDetail,
  PersonList,
  PersonOpenItem,
  PersonUpdateData,
} from '@opelaris/shared';
import { DataSource, type EntityManager } from 'typeorm';
import type { AuthContext } from '../../common/auth/auth-context.js';
import { APP_CONFIG } from '../../config/app-config.module.js';
import type { AppConfig } from '../../config/env.js';
import { User } from '../users/user.entity.js';
import { WhatsAppService } from '../whatsapp/whatsapp.service.js';
import { Person, WhatsAppReminder } from './entities.js';
import { assertVersion } from './finance-dates.js';
import { today } from './finance-dates.js';
import { FinanceErrors } from './finance-errors.js';
import { HistoryService } from './history.service.js';
import { toCents } from './money.js';
import { ReceivablesService } from './receivables.service.js';
import { cardItemsJson, isUniqueViolation, transactionLabel } from './sql.js';

const MAX_REMINDERS = 20;

export type OwnedOpenItem = PersonOpenItem & { personId: string };

/** Pessoas que devem pagar movimentações do usuário (Q-31). */
@Injectable()
export class PeopleService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly receivables: ReceivablesService,
    private readonly historyLog: HistoryService,
    private readonly whatsapp: WhatsAppService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  async list(ctx: AuthContext): Promise<PersonList> {
    const manager = this.dataSource.manager;
    const user = await manager.findOneByOrFail(User, { id: ctx.userId });
    const people = await manager.find(Person, { where: { workspaceId: ctx.workspaceId } });
    const items = await this.openItems(manager, ctx.workspaceId);
    return {
      items: people
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
        .map((person) =>
          toDto(
            person,
            items.filter((item) => item.personId === person.id),
          ),
        ),
      reminders: {
        active: this.whatsapp.isActiveFor(user),
        daysBefore: this.config.whatsapp.reminderDays,
      },
    };
  }

  async get(
    workspaceId: string,
    id: string,
    manager = this.dataSource.manager,
  ): Promise<PersonDetail> {
    const person = await this.load(manager, workspaceId, id);
    const items = await this.openItems(manager, workspaceId, id);
    const reminders = await manager.find(WhatsAppReminder, {
      where: { workspaceId, personId: id },
      order: { createdAt: 'DESC', id: 'DESC' },
      take: MAX_REMINDERS,
    });
    return {
      ...toDto(person, items),
      openItems: items.map(({ personId: _personId, ...item }) => item),
      reminders: reminders.map((item) => ({
        id: item.id,
        dueDate: item.dueDate,
        amountCents: item.amountCents,
        status: item.status,
        createdAt: item.createdAt.toISOString(),
      })),
    };
  }

  create(ctx: AuthContext, data: PersonCreateData): Promise<PersonDetail> {
    return this.write(async (manager) => {
      const person = await manager.save(
        manager.create(Person, { ...data, workspaceId: ctx.workspaceId }),
      );
      await this.historyLog.record(manager, ctx, 'person', person.id, 'created');
      return this.get(ctx.workspaceId, person.id, manager);
    });
  }

  update(ctx: AuthContext, id: string, data: PersonUpdateData): Promise<PersonDetail> {
    return this.write(async (manager) => {
      const cards = await this.receivables.lockCardsOf(manager, ctx.workspaceId, id);
      const person = await this.load(manager, ctx.workspaceId, id, true);
      assertVersion(person.version, data.version);
      const { version: _version, ...fields } = data;
      Object.assign(person, fields);
      await manager.save(person);
      // O nome aparece nas receitas a receber do cartão (Q-32).
      for (const cardId of cards) await this.receivables.sync(manager, ctx, cardId);
      // Sem os valores: nome e telefone de terceiros não ficam na auditoria (LGPD).
      await this.historyLog.record(manager, ctx, 'person', id, 'updated');
      return this.get(ctx.workspaceId, id, manager);
    });
  }

  /**
   * Apaga os dados da pessoa; as movimentações continuam, sem ela. Compras no cartão voltam a ser
   * do titular, então as receitas que elas geraram e ninguém pagou saem (Q-32).
   */
  async remove(ctx: AuthContext, id: string): Promise<void> {
    await this.write(async (manager) => {
      // Cartões antes da pessoa: mesma ordem das compras.
      const cards = await this.receivables.lockCardsOf(manager, ctx.workspaceId, id);
      await this.load(manager, ctx.workspaceId, id, true);
      await manager.delete(Person, { id, workspaceId: ctx.workspaceId });
      for (const cardId of cards) await this.receivables.sync(manager, ctx, cardId);
      await this.historyLog.record(manager, ctx, 'person', id, 'deleted');
    });
  }

  /** Pessoa escolhida num lançamento: precisa ser do mesmo ambiente. */
  async assertUsable(
    manager: EntityManager,
    workspaceId: string,
    personId: string | null,
  ): Promise<void> {
    if (personId === null) return;
    if (!(await manager.existsBy(Person, { id: personId, workspaceId }))) {
      throw FinanceErrors.personInvalid();
    }
  }

  /**
   * O que as pessoas têm em aberto, por vencimento:
   * lançamentos pendentes, pelo valor que falta. Compras no cartão entram pelas receitas a
   * receber que geram (Q-32), não pela fatura.
   */
  async openItems(
    manager: EntityManager,
    workspaceId: string,
    personId: string | null = null,
  ): Promise<OwnedOpenItem[]> {
    const transactions: {
      id: string;
      person_id: string;
      description: string;
      due_date: string;
      amount_cents: string;
      remaining: string;
      card_name: string | null;
      card_items: PersonOpenItem['cardItems'];
    }[] = await manager.query(
      `SELECT t.id, t.person_id, ${transactionLabel('t')} AS description, t.due_date, t.amount_cents,
              cc.name AS card_name, ${cardItemsJson('t.invoice_id', 't.person_id')} AS card_items,
              t.amount_cents - COALESCE((SELECT SUM(s.amount_cents) FROM settlements s
                 WHERE s.transaction_id = t.id AND s.reversed_at IS NULL), 0) AS remaining
         FROM transactions t LEFT JOIN credit_cards cc ON cc.id = t.card_id
        WHERE t.workspace_id = $1 AND t.status = 'pending' AND t.person_id IS NOT NULL
          AND ($2::uuid IS NULL OR t.person_id = $2)
          -- Recorrência: o ano à frente já está lançado, mas só a próxima vez é dívida de agora.
          AND NOT EXISTS (SELECT 1 FROM transactions sooner
                           WHERE sooner.recurrence_id = t.recurrence_id AND sooner.status = 'pending'
                             AND sooner.occurrence_date > $3::date
                             AND sooner.occurrence_date < t.occurrence_date)`,
      [workspaceId, personId, today()],
    );
    return transactions
      .map((row): OwnedOpenItem => ({
        // No cartão, o total entra na chave: ele cresce até a fatura fechar.
        key: row.card_name
          ? `card:${row.id}:${row.due_date}:${row.amount_cents}`
          : `transaction:${row.id}:${row.due_date}`,
        personId: row.person_id,
        transactionId: row.id,
        cardName: row.card_name,
        cardItems: row.card_items,
        description: row.description,
        amountCents: toCents(row.remaining),
        dueDate: row.due_date,
      }))
      .sort(
        (a, b) =>
          a.dueDate.localeCompare(b.dueDate) ||
          a.description.localeCompare(b.description, 'pt-BR') ||
          a.key.localeCompare(b.key),
      );
  }

  private async load(
    manager: EntityManager,
    workspaceId: string,
    id: string,
    lock = false,
  ): Promise<Person> {
    const person = await manager.findOne(Person, {
      where: { id, workspaceId },
      ...(lock ? { lock: { mode: 'pessimistic_write' as const } } : {}),
    });
    if (!person) throw FinanceErrors.notFound('Pessoa');
    return person;
  }

  private async write<T>(work: (manager: EntityManager) => Promise<T>): Promise<T> {
    try {
      return await this.dataSource.transaction(work);
    } catch (error) {
      if (isUniqueViolation(error, 'people_name_unique')) throw FinanceErrors.personNameInUse();
      throw error;
    }
  }
}

function toDto(person: Person, items: readonly PersonOpenItem[]): PersonDto {
  return {
    id: person.id,
    name: person.name,
    phone: person.phone,
    remindersEnabled: person.remindersEnabled,
    openCents: items.reduce((sum, item) => sum + item.amountCents, 0),
    nextDueDate: items[0]?.dueDate ?? null,
    version: person.version,
  };
}
