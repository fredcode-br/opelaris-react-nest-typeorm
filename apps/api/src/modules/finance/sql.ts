/** Trechos SQL reutilizados para montar referências já no formato dos contratos. */
export const accountRefJson = (alias: string) =>
  `json_build_object('id', ${alias}.id, 'name', ${alias}.name, 'color', ${alias}.color, 'icon', ${alias}.icon, 'archived', ${alias}.archived_at IS NOT NULL)`;

export const categoryRefJson = (alias: string, parentAlias: string) =>
  `json_build_object('id', ${alias}.id, 'name', ${alias}.name, 'type', ${alias}.type, 'color', ${alias}.color, 'icon', ${alias}.icon, 'parentName', ${parentAlias}.name, 'archived', ${alias}.archived_at IS NOT NULL)`;

export const cardRefJson = (alias: string) =>
  `json_build_object('id', ${alias}.id, 'name', ${alias}.name, 'color', ${alias}.color, 'icon', ${alias}.icon, 'archived', ${alias}.archived_at IS NOT NULL)`;

/** Nulo sem pessoa (LEFT JOIN). */
export const personRefJson = (alias: string) =>
  `CASE WHEN ${alias}.id IS NOT NULL THEN json_build_object('id', ${alias}.id, 'name', ${alias}.name) END`;

/** Escapa curingas do LIKE para pesquisar o texto como digitado. */
export const escapeLike = (value: string) => value.replace(/[\\%_]/g, (match) => `\\${match}`);

/** Entradas do ledger que valem (nem estorno, nem estornadas). */
export const EFFECTIVE_ENTRY = `e.reverses_entry_id IS NULL
  AND NOT EXISTS (SELECT 1 FROM account_entries r WHERE r.reverses_entry_id = e.id)`;

/** Constrói parâmetros posicionais ($1, $2…) sem concatenar valores no SQL. */
export class SqlParams {
  readonly values: unknown[] = [];
  add(value: unknown): string {
    this.values.push(value);
    return `$${this.values.length}`;
  }
}

/** Postgres: violação de unicidade com nome de índice/constraint. */
export function isUniqueViolation(error: unknown, constraint: string): boolean {
  const driverError = (error as { driverError?: { code?: string; constraint?: string } })
    .driverError;
  return driverError?.code === '23505' && driverError.constraint === constraint;
}

export function isCheckViolation(error: unknown, constraint: string): boolean {
  const driverError = (error as { driverError?: { code?: string; constraint?: string } })
    .driverError;
  return driverError?.code === '23514' && driverError.constraint === constraint;
}
