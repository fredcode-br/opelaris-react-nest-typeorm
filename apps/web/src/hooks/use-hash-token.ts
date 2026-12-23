import { useEffect, useState } from 'react';

const TOKEN_PATTERN = /^[\w-]{43}$/;

function readToken(): string | null {
  const value = new URLSearchParams(window.location.hash.slice(1)).get('token');
  return value && TOKEN_PATTERN.test(value) ? value : null;
}

/**
 * Lê o token de uso único do fragmento da URL (`#token=...`) e o remove do endereço,
 * para não ficar no histórico, em capturas de tela nem no cabeçalho Referer.
 *
 * A remoção fica no efeito, e não na leitura: o React pode descartar e refazer uma renderização
 * antes de exibi-la, e a segunda leitura não encontraria mais o token de um link válido.
 */
export function useHashToken(): string | null {
  const [token] = useState(readToken);
  useEffect(() => {
    if (!window.location.hash) return;
    window.history.replaceState(
      window.history.state,
      '',
      window.location.pathname + window.location.search,
    );
  }, []);
  return token;
}
