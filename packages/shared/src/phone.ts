/**
 * Telefone brasileiro (RN030, Q-7): DDD + 8 dígitos (fixo) ou 9 dígitos começando por 9 (celular).
 * Aceita máscaras e o prefixo +55; guarda no formato E.164 ("+5511987654321").
 */
export function normalizeBrazilianPhone(input: string): string | null {
  let digits = input.replace(/\D/g, '');
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith('55')) {
    digits = digits.slice(2);
  }
  if (digits.length !== 10 && digits.length !== 11) return null;

  const ddd = digits.slice(0, 2);
  const subscriber = digits.slice(2);
  if (!/^[1-9][1-9]$/.test(ddd)) return null;
  if (subscriber.length === 9 && !subscriber.startsWith('9')) return null;
  if (subscriber.length === 8 && !/^[2-8]/.test(subscriber)) return null;
  return `+55${digits}`;
}

/** "+5511987654321" → "(11) 98765-4321"; "+551132654321" → "(11) 3265-4321". */
export function formatBrazilianPhone(e164: string): string {
  const digits = e164.replace(/\D/g, '').replace(/^55/, '');
  const ddd = digits.slice(0, 2);
  const subscriber = digits.slice(2);
  const split = subscriber.length - 4;
  return `(${ddd}) ${subscriber.slice(0, split)}-${subscriber.slice(split)}`;
}
