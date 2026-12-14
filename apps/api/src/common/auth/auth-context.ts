/** Identidade do requisitante, extraída SOMENTE do access token validado. */
export interface AuthContext {
  userId: string;
  /** Ambiente do usuário: todo acesso a dados financeiros filtra por ele. */
  workspaceId: string;
  /** Sessão (família de refresh tokens) que emitiu o token. */
  sessionId: string;
}

declare module 'express' {
  interface Request {
    auth?: AuthContext;
  }
}
