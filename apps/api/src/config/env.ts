import { z } from 'zod';

const booleanFromString = z.enum(['true', 'false']).transform((value) => value === 'true');

/** Valor de exemplo do .env.example: aceito só fora de produção. */
const EXAMPLE_JWT_SECRET = 'troque-este-segredo-de-desenvolvimento-por-um-aleatorio';

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    API_PORT: z.coerce.number().int().min(1).max(65_535).default(3000),
    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/, message: 'deve ser uma URL postgres://' }),
    DATABASE_SSL: booleanFromString.default(false),
    CORS_ORIGINS: z.string().default('http://localhost:5173'),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
    SWAGGER_ENABLED: booleanFromString.optional(),
    /** Atrás de proxy reverso (produção): usa X-Forwarded-For para o IP do rate limit. */
    TRUST_PROXY: booleanFromString.default(false),
    /** Requisições por minuto e por IP em toda a API. */
    RATE_LIMIT: z.coerce.number().int().min(1).default(120),

    // ---------- Autenticação ----------
    JWT_ACCESS_SECRET: z.string().min(32, 'deve ter pelo menos 32 caracteres'),
    COOKIE_SECURE: booleanFromString.optional(),
    /** Tentativas por minuto e por IP em login, cadastro e recuperação de senha. */
    AUTH_RATE_LIMIT: z.coerce.number().int().min(1).default(10),
    /** Endereço do app web, usado nos links enviados por e-mail. */
    APP_URL: z.url({ message: 'deve ser uma URL' }).default('http://localhost:5173'),

    // ---------- E-mail ----------
    MAIL_TRANSPORT: z.enum(['file', 'smtp', 'resend', 'none', 'memory']).default('file'),
    MAIL_FROM: z.string().min(3).default('Opelaris <nao-responda@opelaris.local>'),
    SMTP_URL: z
      .url({ protocol: /^smtps?$/, message: 'deve ser uma URL smtp:// ou smtps://' })
      .optional(),
    /** Chave da API do Resend (HTTPS; o Railway bloqueia SMTP fora do plano Pro). */
    RESEND_API_KEY: z.string().min(1).optional(),
    MAIL_OUTBOX_DIR: z.string().min(1).default('.data/outbox'),

    // ---------- Arquivos ----------
    STORAGE_DIR: z.string().min(1).default('.data/uploads'),
    /** Build do app web servido pela própria API (produção). Vazio: só a API. */
    WEB_DIST_DIR: z.string().min(1).optional(),
  })
  .superRefine((env, ctx) => {
    if (env.MAIL_TRANSPORT === 'smtp' && !env.SMTP_URL) {
      ctx.addIssue({
        code: 'custom',
        path: ['SMTP_URL'],
        message: 'obrigatório quando MAIL_TRANSPORT=smtp',
      });
    }
    if (env.MAIL_TRANSPORT === 'resend' && !env.RESEND_API_KEY) {
      ctx.addIssue({
        code: 'custom',
        path: ['RESEND_API_KEY'],
        message: 'obrigatório quando MAIL_TRANSPORT=resend',
      });
    }
    if (env.NODE_ENV === 'production') {
      if (env.JWT_ACCESS_SECRET === EXAMPLE_JWT_SECRET) {
        ctx.addIssue({
          code: 'custom',
          path: ['JWT_ACCESS_SECRET'],
          message: 'use um segredo próprio em produção',
        });
      }
      if (!['smtp', 'resend', 'none'].includes(env.MAIL_TRANSPORT)) {
        ctx.addIssue({
          code: 'custom',
          path: ['MAIL_TRANSPORT'],
          message: 'deve ser smtp, resend ou none em produção',
        });
      }
      if (env.COOKIE_SECURE === false) {
        ctx.addIssue({
          code: 'custom',
          path: ['COOKIE_SECURE'],
          message: 'não pode ser false em produção',
        });
      }
    }
  })
  .transform((env) => ({
    nodeEnv: env.NODE_ENV,
    port: env.API_PORT,
    databaseUrl: env.DATABASE_URL,
    databaseSsl: env.DATABASE_SSL,
    corsOrigins: env.CORS_ORIGINS.split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
    logLevel: env.LOG_LEVEL,
    swaggerEnabled: env.SWAGGER_ENABLED ?? env.NODE_ENV !== 'production',
    trustProxy: env.TRUST_PROXY,
    rateLimitPerMinute: env.RATE_LIMIT,
    auth: {
      jwtAccessSecret: env.JWT_ACCESS_SECRET,
      cookieSecure: env.COOKIE_SECURE ?? env.NODE_ENV === 'production',
      rateLimitPerMinute: env.AUTH_RATE_LIMIT,
      appUrl: env.APP_URL.replace(/\/$/, ''),
    },
    mail: {
      transport: env.MAIL_TRANSPORT,
      from: env.MAIL_FROM,
      smtpUrl: env.SMTP_URL,
      resendApiKey: env.RESEND_API_KEY,
      outboxDir: env.MAIL_OUTBOX_DIR,
    },
    storageDir: env.STORAGE_DIR,
    webDistDir: env.WEB_DIST_DIR,
  }));

export type AppConfig = z.output<typeof envSchema>;

/**
 * Lê e valida as variáveis de ambiente. Falha na inicialização com uma mensagem
 * que cita apenas o nome das variáveis, nunca os seus valores (evita vazar segredos).
 */
export function loadConfig(source: NodeJS.ProcessEnv = process.env): AppConfig {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const problems = result.error.issues
      .map((issue) => `${issue.path.join('.') || '(raiz)'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Configuração de ambiente inválida — ${problems}`);
  }
  return result.data;
}
