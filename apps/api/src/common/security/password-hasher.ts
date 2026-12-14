import { Injectable } from '@nestjs/common';
import { type Algorithm, hash, verify } from '@node-rs/argon2';

/** `Algorithm.Argon2id` (const enum do pacote, inacessível com isolatedModules). */
const ARGON2ID = 2 as Algorithm;

/** Parâmetros mínimos do OWASP para Argon2id: 19 MiB, 2 iterações, 1 via. */
const ARGON2_OPTIONS = {
  algorithm: ARGON2ID,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
} as const;

@Injectable()
export class PasswordHasher {
  /** Hash usado quando o e-mail não existe, para o login levar o mesmo tempo (evita enumeração). */
  private readonly dummyHash = hash('opelaris-dummy-password', ARGON2_OPTIONS);

  hash(password: string): Promise<string> {
    return hash(password, ARGON2_OPTIONS);
  }

  async verify(passwordHash: string | null, password: string): Promise<boolean> {
    try {
      return await verify(passwordHash ?? (await this.dummyHash), password);
    } catch {
      return false;
    }
  }
}
