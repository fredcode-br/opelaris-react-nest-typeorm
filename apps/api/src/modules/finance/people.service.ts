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
import { FinanceErrors } from './finance-errors.js';
import { HistoryService } from './history.service.js';
import { InvoiceBook } from './invoice-book.service.js';
import { toCents } from './money.js';
import { isUniqueViolation } from './sql.js';

const MAX_REMINDERS = 20;

export type OwnedOpenItem = PersonOpenItem & { personId: string };

/** Pessoas que devem pagar movimentações do usuário (Q-31). */
@Injectable()
export class PeopleService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly book: InvoiceBook,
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
      const person = await this.load(manager, ctx.workspaceId, id, true);
      assertVersion(person.version, data.version);
      const { version: _version, ...fields } = data;
      Object.assign(person, fields);
      await manager.save(person);
      // Sem os valores: nome e telefone de terceiros não ficam na auditoria (LGPD).
      await this.historyLog.record(manager, ctx, 'person', id, 'updated');
      return this.get(ctx.workspaceId, id, manager);
    });
  }

  /** Apaga os dados da pessoa; as movimentações continuam, sem ela. */
  async remove(ctx: AuthContext, id: string): Promise<void> {
    await this.write(async (manager) => {
      await this.load(manager, ctx.workspaceId, id, true);
      await manager.delete(Person, { id, workspaceId: ctx.workspaceId });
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
   * - lançamentos pendentes, pelo valor que falta;
   * - parcelas e créditos de compras no cartão, no vencimento da fatura em que caíram, enquanto
   *   a fatura não estiver paga. Compras canceladas ficam de fora.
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
      remaining: string;
    }[] = await manager.query(
      `SELECT t.id, t.person_id, t.description, t.due_date,
              t.amount_cents - COALESCE((SELECT SUM(s.amount_cents) FROM settlements s
                 WHERE s.transaction_id = t.id AND s.reversed_at IS NULL), 0) AS remaining
         FROM transactions t
        WHERE t.workspace_id = $1 AND t.status = 'pending' AND t.person_id IS NOT NULL
          AND ($2::uuid IS NULL OR t.person_id = $2)`,
      [workspaceId, personId],
    );
    const cardItems: {
      id: string;
      kind: 'installment' | 'credit';
      purchase_id: string;
      person_id: string;
      card_id: string;
      invoice_id: string;
      description: string;
      amount_cents: string;
      due_date: string;
      installment_number: number | null;
      installments_count: number;
    }[] = await manager.query(
      `SELECT it.id, it.kind, it.purchase_id, p.person_id, it.card_id, it.invoice_id,
              it.description, it.amount_cents, i.due_date, it.installment_number,
              p.installments_count
         FROM invoice_items it
         JOIN purchases p ON p.id = it.purchase_id
         JOIN invoices i ON i.id = it.invoice_id
        WHERE p.workspace_id = $1 AND p.status = 'active' AND p.person_id IS NOT NULL
          AND ($2::uuid IS NULL OR p.person_id = $2)`,
      [workspaceId, personId],
    );
    const cardIds = [...new Set(cardItems.map((item) => item.card_id))];
    const paid = new Set(
      [...(await this.book.summaries(manager, workspaceId, cardIds)).values()]
        .flat()
        .filter((invoice) => invoice.status === 'paid')
        .map((invoice) => invoice.id),
    );

    return [
      ...transactions.map((row): OwnedOpenItem => ({
        key: `transaction:${row.id}:${row.due_date}`,
        personId: row.person_id,
        kind: 'transaction',
        sourceId: row.id,
        description: row.description,
        amountCents: toCents(row.remaining),
        dueDate: row.due_date,
      })),
      ...cardItems
        .filter((row) => !paid.has(row.invoice_id))
        .map((row): OwnedOpenItem => ({
          // Editar a compra recria as parcelas: a chave usa a compra e o número, não a linha.
          key:
            row.kind === 'credit'
              ? `credit:${row.id}:${row.due_date}`
              : `purchase:${row.purchase_id}:${row.installment_number}:${row.due_date}`,
          personId: row.person_id,
          kind: 'purchase',
          sourceId: row.purchase_id,
          description:
            row.kind === 'installment' && row.installments_count > 1
              ? `${row.description} (${row.installment_number}/${row.installments_count})`
              : row.description,
          amountCents: toCents(row.amount_cents),
          dueDate: row.due_date,
        })),
    ].sort(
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
