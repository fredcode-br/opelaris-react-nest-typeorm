/** Destino seguro após entrar: só caminhos internos (evita redirecionamento aberto). */
export function safeRedirect(value: string | null): string {
  if (!value?.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return '/';
  return value;
}
