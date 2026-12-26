import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { addDays, DEFAULT_TIMEZONE, formatBRL } from '@opelaris/shared';
import { DataSource, type EntityManager, In } from 'typeorm';
import { APP_CONFIG } from '../../config/app-config.module.js';
import type { AppConfig } from '../../config/env.js';
import { WhatsAppRejectedError, WhatsAppService } from '../whatsapp/whatsapp.service.js';
import { Person, WhatsAppReminder, WhatsAppReminderItem } from './entities.js';
import { today } from './finance-dates.js';
import { type OwnedOpenItem, PeopleService } from './people.service.js';
import { RecurrencesService } from './recurrences.service.js';

const CHECK_INTERVAL_MS = 15 * 60 * 1000;
/** Só em horário comercial (horário de Brasília): das 9h às 19h59. */
const FIRST_HOUR = 9;
const LAST_HOUR = 19;
/** Recusas aceitas por dia para a mesma pessoa e vencimento antes de desistir até amanhã. */
const MAX_DAILY_FAILURES = 3;
/** O corpo do modelo tem limite de 1024 caracteres, somando as variáveis. */
const MAX_ITEMS_TEXT = 600;

const hourFormatter = new Intl.DateTimeFormat('en-US', {
  hour: 'numeric',
  hourCycle: 'h23',
  timeZone: DEFAULT_TIMEZONE,
});

interface Target {
  workspace_id: string;
  user_id: string;
  full_name: string;
  email: string;
}

/**
 * Lembretes de vencimento pelo WhatsApp (Q-31): uma mensagem por pessoa e vencimento, somando
 * tudo o que vence naquele dia.
 *
 * O registro é gravado antes do envio. Se o servidor cair ou o WhatsApp não responder, a
 * mensagem fica "sem confirmação" e não é repetida: é melhor faltar um lembrete do que cobrar
 * a pessoa duas vezes. Só recusas explícitas são tentadas de novo.
 */
@Injectable()
export class RemindersService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RemindersService.name);
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    private readonly dataSource: DataSource,
    private readonly people: PeopleService,
    private readonly recurrences: RecurrencesService,
    private readonly whatsapp: WhatsAppService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  onModuleInit(): void {
    if (this.config.whatsapp.transport === 'none') return;
    this.timer = setInterval(() => {
      this.run().catch((error: unknown) =>
        this.logger.error(`Falha nos lembretes: ${(error as Error).name}`),
      );
    }, CHECK_INTERVAL_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  /** Envia o que vence nos próximos dias. Repetir não duplica. */
  async run(now = new Date()): Promise<void> {
    const hour = Number(hourFormatter.format(now));
    if (this.running || hour < FIRST_HOUR || hour > LAST_HOUR) return;
    this.running = true;
    try {
      for (const target of await this.targets()) {
        try {
          await this.remindWorkspace(target);
        } catch (error) {
          // Um ambiente com problema não impede os demais.
          this.logger.error(`Falha nos lembretes de um ambiente: ${(error as Error).name}`);
        }
      }
    } finally {
      this.running = false;
    }
  }

  private async targets(): Promise<Target[]> {
    const { transport, allowedEmails } = this.config.whatsapp;
    if (transport === 'none' || allowedEmails.length === 0) return [];
    const rows: Target[] = await this.dataSource.query(
      `SELECT w.id AS workspace_id, u.id AS user_id, u.full_name, u.email
         FROM workspaces w JOIN users u ON u.id = w.owner_user_id
        WHERE NOT u.is_demo AND lower(u.email::text) = ANY($1)
          AND EXISTS (SELECT 1 FROM people p WHERE p.workspace_id = w.id AND p.reminders_enabled)`,
      [allowedEmails],
    );
    return rows.filter((row) => this.whatsapp.isActiveFor({ email: row.email, isDemo: false }));
  }

  private async remindWorkspace(target: Target): Promise<void> {
    // Cobranças recorrentes só entram na fatura no primeiro acesso do dia: aqui ninguém acessou.
    await this.recurrences.launchWorkspace({
      workspaceId: target.workspace_id,
      userId: target.user_id,
    });
    const from = today();
    const until = addDays(from, this.config.whatsapp.reminderDays);
    const items = await this.people.openItems(this.dataSource.manager, target.workspace_id);
    const groups = new Map<string, OwnedOpenItem[]>();
    for (const item of items) {
      if (item.dueDate < from || item.dueDate > until) continue;
      const key = `${item.personId}:${item.dueDate}`;
      groups.set(key, [...(groups.get(key) ?? []), item]);
    }
    for (const group of groups.values()) await this.remind(target, group);
  }

  private async remind(target: Target, group: OwnedOpenItem[]): Promise<void> {
    const claim = await this.claim(target.workspace_id, group);
    if (!claim) return;
    const { person, reminder, items } = claim;
    try {
      await this.whatsapp.send({
        to: person.phone,
        params: [
          person.name,
          target.full_name,
          formatBRL(reminder.amountCents),
          reminder.dueDate.split('-').reverse().join('/'),
          describe(items),
        ],
      });
      await this.dataSource.manager.update(WhatsAppReminder, reminder.id, { status: 'sent' });
    } catch (error) {
      if (!(error instanceof WhatsAppRejectedError)) return;
      await this.dataSource.transaction(async (manager) => {
        await manager.update(WhatsAppReminder, reminder.id, { status: 'failed' });
        // Libera os itens para a próxima tentativa, com os valores que valerem até lá.
        await manager.delete(WhatsAppReminderItem, { reminderId: reminder.id });
      });
    }
  }

  /**
   * A receita do cartão cresce enquanto a fatura está aberta: se o total passou do que a pessoa já
   * foi avisada, sai um novo lembrete com o valor atualizado, no máximo um por dia.
   */
  private async raisedCardItems(
    manager: EntityManager,
    personId: string,
    dueDate: string,
    group: readonly OwnedOpenItem[],
  ): Promise<Set<string>> {
    const result = new Set<string>();
    for (const item of group.filter(({ cardName }) => cardName !== null)) {
      const prefix = `card:${item.transactionId}:${dueDate}:`;
      const [last]: { cents: string | null; today: boolean | null }[] = await manager.query(
        `SELECT MAX(split_part(ri.item_key, ':', 4)::bigint) AS cents,
                bool_or((r.created_at AT TIME ZONE $3)::date = $4::date) AS today
           FROM whatsapp_reminder_items ri JOIN whatsapp_reminders r ON r.id = ri.reminder_id
          WHERE ri.person_id = $1 AND ri.item_key LIKE $2 || '%'`,
        [personId, prefix, DEFAULT_TIMEZONE, today()],
      );
      const notified = last?.cents ? Number(last.cents) : 0;
      const total = Number(item.key.slice(prefix.length));
      if (total > notified && !last?.today) result.add(item.key);
    }
    return result;
  }

  /** Reserva os itens ainda não lembrados. Trava a pessoa: duas execuções não se atropelam. */
  private claim(workspaceId: string, group: OwnedOpenItem[]) {
    const [first] = group;
    if (!first) return Promise.resolve(null);
    const { personId, dueDate } = first;
    return this.dataSource.transaction(async (manager) => {
      const person = await manager.findOne(Person, {
        where: { id: personId, workspaceId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!person?.remindersEnabled) return null;
      const done = await manager.findBy(WhatsAppReminderItem, {
        personId,
        itemKey: In(group.map((item) => item.key)),
      });
      const doneKeys = new Set(done.map((item) => item.itemKey));
      const raised = await this.raisedCardItems(manager, personId, dueDate, group);
      const items = group.filter((item) =>
        item.cardName === null ? !doneKeys.has(item.key) : raised.has(item.key),
      );
      const amountCents = items.reduce((sum, item) => sum + item.amountCents, 0);
      if (amountCents <= 0) return null;
      const [failures]: { n: number }[] = await manager.query(
        `SELECT COUNT(*)::int AS n FROM whatsapp_reminders
          WHERE person_id = $1 AND due_date = $2 AND status = 'failed'
            AND (created_at AT TIME ZONE $3)::date = $4::date`,
        [personId, dueDate, DEFAULT_TIMEZONE, today()],
      );
      if ((failures?.n ?? 0) >= MAX_DAILY_FAILURES) return null;
      const reminder = await manager.save(
        manager.create(WhatsAppReminder, {
          workspaceId,
          personId,
          dueDate,
          amountCents,
          status: 'unconfirmed',
        }),
      );
      await manager.insert(
        WhatsAppReminderItem,
        items.map((item) => ({ personId, itemKey: item.key, reminderId: reminder.id })),
      );
      return { person, reminder, items };
    });
  }
}

/**
 * O que está sendo cobrado: lançamentos pela descrição, cartão com cada gasto e o valor dele.
 * "Aluguel; Cartão X: Internet R$ 50,00; Mercado R$ 50,00 e mais 4": cabe no limite do modelo.
 */
function describe(items: readonly OwnedOpenItem[]): string {
  const names = items.flatMap((item) => {
    if (item.cardItems.length === 0) return [item.description];
    const lines = item.cardItems.map(
      (entry) => `${entry.description} ${formatBRL(entry.amountCents)}`,
    );
    const total = item.cardItems.reduce((sum, entry) => sum + entry.amountCents, 0);
    // Parte já paga, estornos e descontos: a soma dos gastos precisa bater com o valor cobrado.
    if (total > item.amountCents) {
      lines.push(`já abatido ${formatBRL(total - item.amountCents)}`);
    }
    return [`${item.cardName}: ${lines[0]}`, ...lines.slice(1)];
  });
  const shown: string[] = [];
  for (const name of names) {
    if ([...shown, name].join('; ').length > MAX_ITEMS_TEXT) break;
    shown.push(name);
  }
  const hidden = names.length - shown.length;
  return hidden > 0 ? `${shown.join('; ')} e mais ${hidden}` : shown.join('; ');
}
