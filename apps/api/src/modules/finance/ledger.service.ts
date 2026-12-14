import { Injectable } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import { AccountEntry, type EntryKind } from './entities.js';
import { toCents } from './money.js';

interface PostEntry {
  workspaceId: string;
  accountId: string;
  amountCents: number;
  entryDate: string;
  kind: EntryKind;
  settlementId?: string;
  transferId?: string;
  adjustmentId?: string;
  invoicePaymentId?: string;
}

/**
 * Único ponto que escreve no ledger. O saldo de uma conta é sempre
 * saldo inicial + Σ entradas; nada é atualizado ou apagado (estorno = entrada oposta).
 */
@Injectable()
export class LedgerService {
  async post(manager: EntityManager, entry: PostEntry): Promise<AccountEntry> {
    return manager.save(
      manager.create(AccountEntry, {
        workspaceId: entry.workspaceId,
        accountId: entry.accountId,
        amountCents: entry.amountCents,
        entryDate: entry.entryDate,
        kind: entry.kind,
        settlementId: entry.settlementId ?? null,
        transferId: entry.transferId ?? null,
        adjustmentId: entry.adjustmentId ?? null,
        invoicePaymentId: entry.invoicePaymentId ?? null,
        reversesEntryId: null,
      }),
    );
  }

  /**
   * Estorna as entradas ainda ativas de uma origem com entradas opostas na MESMA data:
   * o estorno desfaz o efeito (Q-3, Q-13) e mantém o histórico.
   */
  async reverseBySource(
    manager: EntityManager,
    workspaceId: string,
    source: { settlementId: string } | { transferId: string } | { invoicePaymentId: string },
  ): Promise<number> {
    const [column, sourceId] =
      'settlementId' in source
        ? ['settlement_id', source.settlementId]
        : 'transferId' in source
          ? ['transfer_id', source.transferId]
          : ['invoice_payment_id', source.invoicePaymentId];
    const active = await manager
      .createQueryBuilder(AccountEntry, 'e')
      .where('e.workspace_id = :workspaceId', { workspaceId })
      .andWhere(`e.${column} = :sourceId`, { sourceId })
      .andWhere('e.reverses_entry_id IS NULL')
      .andWhere('NOT EXISTS (SELECT 1 FROM account_entries r WHERE r.reverses_entry_id = e.id)')
      .getMany();
    for (const entry of active) {
      await manager.save(
        manager.create(AccountEntry, {
          workspaceId,
          accountId: entry.accountId,
          amountCents: -entry.amountCents,
          entryDate: entry.entryDate,
          kind: entry.kind,
          settlementId: entry.settlementId,
          transferId: entry.transferId,
          adjustmentId: entry.adjustmentId,
          invoicePaymentId: entry.invoicePaymentId,
          reversesEntryId: entry.id,
        }),
      );
    }
    return active.length;
  }

  /** Saldo atual de cada conta do ambiente (ou das contas indicadas). */
  async balances(
    manager: EntityManager,
    workspaceId: string,
    accountIds?: string[],
  ): Promise<Map<string, number>> {
    const rows: { id: string; balance: string }[] = await manager.query(
      `SELECT a.id, a.initial_balance_cents + COALESCE(SUM(e.amount_cents), 0) AS balance
         FROM accounts a
         LEFT JOIN account_entries e ON e.account_id = a.id
        WHERE a.workspace_id = $1 AND ($2::uuid[] IS NULL OR a.id = ANY($2))
        GROUP BY a.id`,
      [workspaceId, accountIds ?? null],
    );
    return new Map(rows.map((row) => [row.id, toCents(row.balance)]));
  }
}
