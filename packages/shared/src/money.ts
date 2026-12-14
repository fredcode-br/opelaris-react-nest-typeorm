/**
 * Utilitários monetários do Opelaris.
 *
 * Regra (RN014 / RNF004): valores monetários são sempre inteiros em centavos.
 * Nenhum cálculo financeiro usa ponto flutuante binário; a única divisão por 100
 * acontece na formatação para exibição.
 */

/** Valor monetário em centavos (inteiro seguro). */
export type Cents = number;

export function isCents(value: unknown): value is Cents {
  return typeof value === 'number' && Number.isSafeInteger(value);
}

export function assertCents(value: number, label = 'valor'): asserts value is Cents {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError(`O ${label} deve ser um inteiro em centavos.`);
  }
}

const brlFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Formata centavos como moeda brasileira, por exemplo 123456 → "R$ 1.234,56". */
export function formatBRL(cents: Cents): string {
  assertCents(cents);
  return brlFormatter.format(cents / 100);
}

const BRL_INPUT_PATTERN = /^(-)?(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?$/;

/**
 * Converte um texto digitado em pt-BR para centavos, sem usar ponto flutuante.
 * Aceita "1.234,56", "1234,5", "R$ 10", "-3,20". Retorna null quando o texto é inválido.
 */
export function parseBRL(input: string): Cents | null {
  const normalized = input
    .replace(/R\$/i, '')
    .replace(/[\s\u00A0]/g, '')
    .trim();
  const match = BRL_INPUT_PATTERN.exec(normalized);
  if (!match) return null;

  const [, sign, integerPart = '', fractionPart = ''] = match;
  const reais = Number(integerPart.replaceAll('.', ''));
  const centsPart = Number(fractionPart.padEnd(2, '0'));
  const cents = reais * 100 + centsPart;
  if (!Number.isSafeInteger(cents)) return null;
  return sign && cents !== 0 ? -cents : cents;
}

/**
 * Divide um total em parcelas cuja soma é exatamente o total (RN007).
 * Os centavos restantes vão para as primeiras parcelas (RN025).
 * Ex.: 10000 em 3 → [3334, 3333, 3333].
 */
export function splitInstallments(totalCents: Cents, count: number): Cents[] {
  assertCents(totalCents, 'total');
  if (!Number.isSafeInteger(count) || count < 1) {
    throw new RangeError('A quantidade de parcelas deve ser um inteiro maior ou igual a 1.');
  }
  if (totalCents < count) {
    throw new RangeError('O total deve ter pelo menos um centavo por parcela.');
  }
  const base = Math.floor(totalCents / count);
  const remainder = totalCents - base * count;
  return Array.from({ length: count }, (_, index) => (index < remainder ? base + 1 : base));
}

/** Soma centavos garantindo que o resultado continua sendo um inteiro seguro. */
export function sumCents(values: readonly Cents[]): Cents {
  let total = 0;
  for (const value of values) {
    assertCents(value);
    total += value;
  }
  assertCents(total, 'total');
  return total;
}
