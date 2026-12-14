import { z } from 'zod';
import { normalizeBrazilianPhone } from '../phone.js';

/** NIST 800-63B: tamanho mínimo, sem regras de composição forçadas (plano §11). */
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

export const emailSchema = z
  .string({ message: 'Informe o e-mail.' })
  .trim()
  .toLowerCase()
  .min(1, 'Informe o e-mail.')
  .max(254, 'E-mail muito longo.')
  .pipe(z.email({ message: 'Informe um e-mail válido.' }));

export const passwordSchema = z
  .string({ message: 'Informe a senha.' })
  .min(PASSWORD_MIN_LENGTH, `A senha deve ter pelo menos ${PASSWORD_MIN_LENGTH} caracteres.`)
  .max(PASSWORD_MAX_LENGTH, `A senha deve ter no máximo ${PASSWORD_MAX_LENGTH} caracteres.`);

/** Senha atual ou de login: só exige preenchimento (o tamanho não revela nada ao atacante). */
const currentPasswordSchema = z
  .string({ message: 'Informe a senha.' })
  .min(1, 'Informe a senha.')
  .max(PASSWORD_MAX_LENGTH, 'Senha inválida.');

export const fullNameSchema = z
  .string({ message: 'Informe o nome completo.' })
  .transform((value) => value.trim().replace(/\s+/g, ' '))
  .pipe(z.string().min(2, 'Informe o nome completo.').max(120, 'Use até 120 caracteres.'));

export const phoneSchema = z
  .string({ message: 'Informe o telefone.' })
  .trim()
  .min(1, 'Informe o telefone.')
  .transform((value, ctx) => {
    const normalized = normalizeBrazilianPhone(value);
    if (!normalized) {
      ctx.addIssue({
        code: 'custom',
        message: 'Informe um telefone com DDD, ex.: (11) 98765-4321.',
      });
      return z.NEVER;
    }
    return normalized;
  });

/** Token recebido por e-mail (256 bits em base64url). */
export const emailTokenSchema = z
  .string({ message: 'Link inválido.' })
  .regex(/^[\w-]{43}$/, 'Link inválido ou incompleto.');

export const registerSchema = z.object({
  fullName: fullNameSchema,
  email: emailSchema,
  phone: phoneSchema,
  password: passwordSchema,
  /** Consentimento explícito (LGPD): termos de uso e política de privacidade. */
  acceptTerms: z.literal(true, {
    message: 'É preciso aceitar os termos e a política de privacidade.',
  }),
  rememberMe: z.boolean().default(false),
});

export const loginSchema = z.object({
  email: emailSchema,
  password: currentPasswordSchema,
  rememberMe: z.boolean().default(false),
});

export const forgotPasswordSchema = z.object({ email: emailSchema });

export const resetPasswordSchema = z.object({
  token: emailTokenSchema,
  password: passwordSchema,
});

export const emailTokenBodySchema = z.object({ token: emailTokenSchema });

export const updateProfileSchema = z.object({
  fullName: fullNameSchema,
  phone: phoneSchema,
});

export const changePasswordSchema = z
  .object({
    currentPassword: currentPasswordSchema,
    newPassword: passwordSchema,
  })
  .refine((data) => data.currentPassword !== data.newPassword, {
    path: ['newPassword'],
    message: 'A nova senha deve ser diferente da atual.',
  });

export const changeEmailSchema = z.object({
  newEmail: emailSchema,
  currentPassword: currentPasswordSchema,
});

export const deleteAccountSchema = z.object({
  currentPassword: currentPasswordSchema,
  /** Digitar "EXCLUIR" evita exclusões acidentais. */
  confirmation: z.literal('EXCLUIR', { message: 'Digite EXCLUIR para confirmar.' }),
});

export type RegisterInput = z.input<typeof registerSchema>;
export type RegisterData = z.output<typeof registerSchema>;
export type LoginInput = z.input<typeof loginSchema>;
export type LoginData = z.output<typeof loginSchema>;
export type ForgotPasswordInput = z.input<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.input<typeof resetPasswordSchema>;
export type UpdateProfileInput = z.input<typeof updateProfileSchema>;
export type UpdateProfileData = z.output<typeof updateProfileSchema>;
export type ChangePasswordInput = z.input<typeof changePasswordSchema>;
export type ChangeEmailInput = z.input<typeof changeEmailSchema>;
export type DeleteAccountInput = z.input<typeof deleteAccountSchema>;
