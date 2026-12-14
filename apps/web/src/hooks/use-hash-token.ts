import { useState } from 'react';

const TOKEN_PATTERN = /^[\w-]{43}$/;

/**
 * Lê o token de uso único do fragmento da URL (`#token=...`) e o remove do endereço,
 * para não ficar no histórico, em capturas de tela nem no cabeçalho Referer.
 */
export function useHashToken(): string | null {
  const [token] = useState(() => {
    const value = new URLSearchParams(window.location.hash.slice(1)).get('token');
    if (window.location.hash) {
      window.history.replaceState(
        window.history.state,
        '',
        window.location.pathname + window.location.search,
      );
    }
    return value && TOKEN_PATTERN.test(value) ? value : null;
  });
  return token;
}
