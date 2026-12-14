import { describe, expect, it } from 'vitest';
import { changePasswordSchema, deleteAccountSchema, loginSchema, registerSchema } from './auth.js';

const validRegistration = {
  fullName: '  Maria   da Silva ',
  email: ' Maria@Exemplo.COM ',
  phone: '(11) 98765-4321',
  password: 'uma senha longa',
  acceptTerms: true,
};

describe('registerSchema', () => {
  it('normaliza nome, e-mail e telefone', () => {
    expect(registerSchema.parse(validRegistration)).toEqual({
      fullName: 'Maria da Silva',
      email: 'maria@exemplo.com',
      phone: '+5511987654321',
      password: 'uma senha longa',
      acceptTerms: true,
      rememberMe: false,
    });
  });

  it('exige consentimento, senha mínima e telefone válido, com mensagens em pt-BR', () => {
    const result = registerSchema.safeParse({
      ...validRegistration,
      acceptTerms: false,
      password: 'curta',
      phone: '1234',
      email: 'invalido',
    });
    expect(result.success).toBe(false);
    const messages = Object.fromEntries(
      (result.error?.issues ?? []).map((issue) => [issue.path.join('.'), issue.message]),
    );
    expect(messages).toEqual({
      acceptTerms: 'É preciso aceitar os termos e a política de privacidade.',
      password: 'A senha deve ter pelo menos 8 caracteres.',
      phone: 'Informe um telefone com DDD, ex.: (11) 98765-4321.',
      email: 'Informe um e-mail válido.',
    });
  });

  it('não aceita senha acima de 128 caracteres', () => {
    expect(
      registerSchema.safeParse({ ...validRegistration, password: 'a'.repeat(129) }).success,
    ).toBe(false);
  });
});

describe('loginSchema', () => {
  it('não aplica regra de tamanho à senha de login', () => {
    expect(loginSchema.parse({ email: 'a@b.com', password: 'x' })).toEqual({
      email: 'a@b.com',
      password: 'x',
      rememberMe: false,
    });
  });
});

describe('changePasswordSchema', () => {
  it('recusa nova senha igual à atual', () => {
    const result = changePasswordSchema.safeParse({
      currentPassword: 'mesma senha',
      newPassword: 'mesma senha',
    });
    expect(result.error?.issues[0]?.path).toEqual(['newPassword']);
  });
});

describe('deleteAccountSchema', () => {
  it('exige digitar EXCLUIR', () => {
    expect(
      deleteAccountSchema.safeParse({ currentPassword: 'x', confirmation: 'excluir' }).success,
    ).toBe(false);
    expect(
      deleteAccountSchema.safeParse({ currentPassword: 'x', confirmation: 'EXCLUIR' }).success,
    ).toBe(true);
  });
});
