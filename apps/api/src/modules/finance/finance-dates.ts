import { DEFAULT_TIMEZONE, todayInTimezone } from '@opelaris/shared';
import type { Account } from './entities.js';
import { FinanceErrors } from './finance-errors.js';

/** Hoje no fuso do produto (America/Sao_Paulo). */
export function today(): string {
  return todayInTimezone(DEFAULT_TIMEZONE);
}

/**
 * Q-14: um valor só entra no saldo com data até hoje e não anterior ao saldo inicial
 * da conta (o saldo inicial já representa o passado).
 */
export function assertEffectiveDate(date: string, account: Account, path: string): void {
  if (date > today()) throw FinanceErrors.dateInFuture(path);
  if (date < account.initialBalanceDate) {
    throw FinanceErrors.dateBeforeInitialBalance(path, account.name, account.initialBalanceDate);
  }
}

/** RN015: conta arquivada não recebe novos lançamentos. */
export function assertActive(account: Account, path?: string): void {
  if (account.archivedAt) throw FinanceErrors.accountArchived(account.name, path);
}

export function assertVersion(current: number, expected: number): void {
  if (current !== expected) throw FinanceErrors.versionConflict();
}
