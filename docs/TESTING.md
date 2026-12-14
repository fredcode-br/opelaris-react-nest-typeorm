# Testes

Estratégia aprovada: `ETAPA_1_PLANEJAMENTO.md` §17.

## Ferramentas e comandos

| Nível                         | Ferramenta                                | Comando                 | Local                                                                                      |
| ----------------------------- | ----------------------------------------- | ----------------------- | ------------------------------------------------------------------------------------------ |
| Unitário                      | Vitest                                    | `pnpm test`             | `packages/shared/src/*.test.ts`, `apps/api/src/**/*.spec.ts`, `apps/web/src/**/*.test.tsx` |
| Integração (API + PostgreSQL) | Vitest + Supertest                        | `pnpm test:integration` | `apps/api/test/*.integration.spec.ts`                                                      |
| E2E + acessibilidade          | Playwright + axe-core (desktop e Pixel 7) | `pnpm test:e2e`         | `apps/web/e2e/`                                                                            |

Integração: usa `DATABASE_URL_TEST` (nome obrigatoriamente terminado em `_test`); o setup global aplica, reverte todas e reaplica as migrations antes da suíte.

## Resultados da última execução (14/12/2026, Etapa 4)

| Suíte                       | Resultado                                                                                      |
| --------------------------- | ---------------------------------------------------------------------------------------------- |
| shared (unitários)          | ✅ 39/39                                                                                       |
| api (unitários)             | ✅ 21/21                                                                                       |
| web (unitários/componentes) | ✅ 53/53                                                                                       |
| Integração API + PostgreSQL | ✅ 37/37                                                                                       |
| E2E (desktop + mobile)      | ✅ 70/70 + 4 ignorados por dispositivo (testes só de desktop ou só de celular), com a API real |

E2E: o Playwright sobe a API compilada na porta 3100 (banco `DATABASE_URL_TEST`, migrations aplicadas, e-mails gravados numa pasta temporária que os testes leem para seguir os links) e o Vite na 5180 apontando para ela. Cada teste das telas do app começa com uma conta nova e conectada (`e2e/support/fixtures.ts`).

O `setup.ts` da web simula `matchMedia` (tema e breakpoints) e `ResizeObserver` (Radix) no jsdom. O servidor dos E2E usa a porta 5180 com `--bypass-lock`, podendo rodar com o `pnpm dev` aberto.

## Rastreabilidade

| Cenário do documento                                 | Teste                                                                   | Status                                        |
| ---------------------------------------------------- | ----------------------------------------------------------------------- | --------------------------------------------- |
| CT012 / US009 — R$ 100 em 3 parcelas soma R$ 100     | `money.test.ts` › splitInstallments                                     | ✅ (utilitário; fluxo completo na Etapa 6)    |
| RN025 — centavos nas primeiras parcelas              | `money.test.ts`                                                         | ✅ (utilitário)                               |
| RN014 / RNF004 — sem ponto flutuante                 | `money.test.ts` (parseBRL 0,10 + 0,20)                                  | ✅ (utilitário)                               |
| RN022 / RN026 — dia inexistente → último dia         | `dates.test.ts`                                                         | ✅ (utilitário)                               |
| RNF001 — sem rolagem horizontal em 360 px            | `e2e/navigation.spec.ts` (Início, Configurações, galeria)               | ✅                                            |
| RNF001 — WCAG A/AA (axe), temas claro e escuro       | `e2e/accessibility.spec.ts` (5 rotas do app × 2 temas × 2 dispositivos) | ✅                                            |
| RNF001 — teclado (pular para o conteúdo)             | `e2e/navigation.spec.ts`, `app-layout.test.tsx`                         | ✅                                            |
| RNF004 — valor digitado sem ponto flutuante          | `money-input.test.tsx`                                                  | ✅                                            |
| RF059 — realizado × previsto distintos               | `BalanceChart` (galeria; dados reais na Etapa 8)                        | Componente pronto                             |
| Tema claro/escuro persistido                         | `theme-provider.test.tsx`, `e2e/navigation.spec.ts`                     | ✅                                            |
| RNF003 — erros padronizados sem stack                | `error-response.spec.ts`, `health.integration.spec.ts`                  | ✅                                            |
| RNF006 — OpenAPI publicado                           | `health.integration.spec.ts`                                            | ✅                                            |
| Migrations reversíveis                               | `test/support/global-setup.ts`                                          | ✅                                            |
| Segurança HTTP (helmet, CORS, limite de corpo)       | `health.integration.spec.ts`                                            | ✅                                            |
| CT004 — cadastro cria ambiente isolado               | `auth.integration` › cadastro; `users.integration` › isolamento         | ✅                                            |
| CT004 — login inválido não concede acesso            | `auth.integration` › login; `e2e/auth.spec.ts`                          | ✅                                            |
| CT004 / RN029 — recuperação por token único (30 min) | `auth.integration` › recuperação; `e2e/auth.spec.ts`                    | ✅                                            |
| RN029 — confirmação de e-mail (24 h, uso único)      | `auth.integration` › confirmação de e-mail; `e2e/auth.spec.ts`          | ✅                                            |
| RN030 — telefone obrigatório, formato BR             | `phone.test.ts`, `schemas/auth.test.ts`, `users.integration`            | ✅                                            |
| CT003 / RNF002 — sessões de outro usuário → 404      | `users.integration` › sessões e isolamento                              | ✅ (recursos financeiros a partir da Etapa 5) |
| RNF002 — refresh rotativo e reuso revoga a sessão    | `auth.integration` › access token e sessão; `auth-session.test`         | ✅                                            |
| RNF002 — limite de tentativas no login               | `auth.integration` › limite de tentativas                               | ✅                                            |
| RNF002 — CSRF nos endpoints com cookie               | `auth.integration` › renovação; CORS                                    | ✅                                            |
| RNF005 / LGPD — exclusão de conta                    | `users.integration` › exclusão; `e2e/auth.spec.ts`                      | ✅                                            |
| RF129 — manter conectado (30 dias) × sessão          | `auth.integration`; `e2e/auth.spec.ts`                                  | ✅                                            |
| RF130 — foto de perfil                               | `users.integration` › foto de perfil                                    | ✅ (E2E de upload não automatizado)           |
| RNF001 — WCAG nas telas públicas                     | `e2e/accessibility.spec.ts` (6 rotas × 2 temas × 2 dispositivos)        | ✅                                            |
| CT001–CT002, CT005–CT011, CT013–CT019                | —                                                                       | Etapas 5–8                                    |

## Regras

Nenhum teste é dado como aprovado sem execução real. Teste falhando nunca é ignorado nem desativado sem registro aqui, com motivo e plano.
