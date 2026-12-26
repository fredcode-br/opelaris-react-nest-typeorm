# Arquitetura

Visão aprovada na Etapa 1 (ver `ETAPA_1_PLANEJAMENTO.md` §7). Este documento descreve o que **existe** e as convenções que guiam o que virá.

## Visão geral

```
Navegador (React SPA) ──/api──► API NestJS (/api/v1) ──► PostgreSQL
                                  │
   helmet · CORS · rate limit · ZodValidationPipe · filtro global de erros · pino
   Guards (Etapa 4): JwtAuthGuard → WorkspaceGuard
   Controllers → Services de domínio (transações) → Repositórios TypeORM
```

Em desenvolvimento, o Vite encaminha `/api` para `localhost:3000`, então web e API compartilham a origem (como em produção, onde a própria API serve o build da web: `web-app.ts`, ADR-065).

## Monorepo

| Pacote            | Papel                                                                                                                                          |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/api`        | Monólito modular NestJS 12 (ESM). Um módulo por domínio em `src/modules`.                                                                      |
| `apps/web`        | SPA React. Organização por funcionalidade em `src/features`.                                                                                   |
| `packages/shared` | Código puro, sem dependência de framework: esquemas Zod, tipos de contrato, dinheiro, datas. Compilado para `dist/` e consumido por web e api. |
| `packages/config` | tsconfig base (`base`, `nest`, `react`, `node-library`).                                                                                       |

## Backend (`apps/api/src`)

| Pasta            | Conteúdo atual                                                                                                                                  |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `config/`        | `env.ts` (validação Zod das variáveis, falha rápida sem expor valores), `AppConfigModule` (token `APP_CONFIG`)                                  |
| `database/`      | `data-source.ts` (opções TypeORM compartilhadas), `database.module.ts`, `migrations/` (lista explícita), `migrate.ts` (executor up/down/status) |
| `common/`        | `AppException`, `HttpExceptionFilter` + `toErrorResponse`, `ZodValidationPipe`, opções de log                                                   |
| `modules/health` | `GET /api/v1/health` (verifica o banco)                                                                                                         |
| `app.setup.ts`   | Configuração HTTP única usada por `main.ts` **e** pelos testes de integração                                                                    |

Módulos previstos (Etapas 4–8): `auth`, `users`, `workspaces`, `sessions`, `mail`, `storage`, `audit`, `accounts`, `ledger`, `categories`, `transactions`, `transfers`, `credit-cards`, `invoices`, `installments`, `budgets`, `dashboard`, `demo`.

### Decisões estruturais (detalhes em DECISIONS.md)

- **Ledger imutável por conta** (`account_entries`): saldo derivado, nunca armazenado.
- **Faturas sob demanda** com status derivado de datas e pagamentos (sem job de fechamento).
- **Visão de fatos** (`expense_income_facts`) única para categorias, orçamentos, metas e dashboard.
- **Concorrência**: `SELECT … FOR UPDATE` no documento de origem + coluna `version`.

## Frontend (`apps/web/src`)

| Pasta                 | Conteúdo                                                                                                         |
| --------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `lib/`                | `http.ts` (cliente único, `ApiError` com mensagem pt-BR), `query-client.ts`, `cn.ts`                             |
| `providers/`          | `AppProviders` (tema, TanStack Query, tooltips, toasts), `ThemeProvider`                                         |
| `routes/`             | `createBrowserRouter` com rotas `lazy`; `/design` só em desenvolvimento                                          |
| `layouts/`            | `AppLayout` (barra lateral, cabeçalho, navegação inferior, lançamento rápido)                                    |
| `pages/`              | Páginas transversais (início, configurações, em construção, 404, galeria)                                        |
| `hooks/`              | `useMediaQuery`, `usePersistentState`, `useDocumentTitle`                                                        |
| `features/<domínio>/` | `api/` (hooks de query/mutation), `components/`, `pages/`                                                        |
| `components/`         | `ui/` (shadcn), `money/`, `data/`, `feedback/`, `form/`, `charts/`, `layout/`, `brand/` — ver `DESIGN_SYSTEM.md` |
| `styles/`             | `globals.css` com tokens (Tailwind v4 `@theme`)                                                                  |

## Fluxo de dados

1. Componente chama hook da feature (`useX`) → TanStack Query → `apiRequest`.
2. API valida (Zod), autoriza (workspace), executa regra no service dentro de transação.
3. Erros voltam padronizados; o frontend mostra `error.message` (já em pt-BR).
