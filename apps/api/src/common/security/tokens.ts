import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

/** Token aleatório de 256 bits em base64url (43 caracteres). */
export function generateOpaqueToken(): string {
  return randomBytes(32).toString('base64url');
}

/**
 * Hash para guardar tokens no banco. Tokens têm 256 bits de entropia, então SHA-256
 * basta (não há o que adivinhar por força bruta) e permite busca por igualdade.
 */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}
