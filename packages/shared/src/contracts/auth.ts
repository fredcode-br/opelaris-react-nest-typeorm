/** Perfil do usuário autenticado (nunca inclui hash de senha ou tokens). */
export interface UserProfile {
  id: string;
  fullName: string;
  email: string;
  /** E.164, ex.: "+5511987654321". */
  phone: string;
  emailVerified: boolean;
  /** Troca de e-mail aguardando confirmação no novo endereço. */
  pendingEmail: string | null;
  hasAvatar: boolean;
  timezone: string;
  createdAt: string;
  /** Conta de demonstração (RF131): dados fictícios, expira em `demoExpiresAt` (RN031). */
  isDemo: boolean;
  demoExpiresAt: string | null;
}

/** Resposta de cadastro, login e renovação. O refresh token vai só no cookie HttpOnly. */
export interface AuthResponse {
  accessToken: string;
  /** Segundos até o access token expirar. */
  expiresIn: number;
  user: UserProfile;
}

export interface SessionInfo {
  id: string;
  /** Ex.: "Chrome no Windows". */
  device: string;
  createdAt: string;
  lastUsedAt: string;
  persistent: boolean;
  current: boolean;
}
