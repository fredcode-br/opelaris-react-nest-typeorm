# Opelaris

**Seu norte financeiro.** SaaS de gestão financeira pessoal: receitas, despesas, contas, cartões, faturas, parcelamentos, limites de gastos e metas de receitas, com a complexidade financeira tratada pelo sistema e uma interface simples para o usuário.

> Status: **Etapa 8 — Dashboard, previsão, vencimentos e demonstração** concluída; pendências em [docs/PROGRESS.md](docs/PROGRESS.md). Próxima: Etapa 9 (qualidade e publicação, com autorização do PO).

## Tecnologias

| Camada        | Tecnologias                                                                                                                              |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Frontend      | React 19, TypeScript, Vite 8, Tailwind CSS 4, React Router 8, TanStack Query 5, Lucide; na Etapa 3: shadcn/ui, React Hook Form, Recharts |
| Backend       | Node.js 24+, NestJS 12 (ESM), TypeORM 1.x, PostgreSQL 19, Swagger/OpenAPI, Zod, pino, helmet, throttler                                  |
| Compartilhado | `@opelaris/shared`: esquemas Zod, contratos, dinheiro em centavos, datas financeiras                                                     |
| Qualidade     | ESLint, Prettier, Vitest, Supertest, Playwright + axe-core                                                                               |
| Infra         | pnpm workspaces, Docker Compose (opcional), GitHub Actions                                                                               |

## Pré-requisitos

- Node.js **24.11+** (testado com 26.13)
- pnpm **12** (`npm install -g pnpm`)
- PostgreSQL **19** — instalação nativa **ou** Docker Desktop
- Git

## Instalação e configuração

```powershell
pnpm install
Copy-Item .env.example .env
```

Banco de dados (PostgreSQL nativo; executar como superusuário):

```powershell
psql -U postgres -f infra/postgres/init.sql
```

Ou, com Docker: `docker compose up -d` (o mesmo script roda na primeira inicialização).

O script cria o usuário `opelaris` e os bancos `opelaris` (desenvolvimento) e `opelaris_test` (testes de integração).

## Execução

```powershell
pnpm build          # compila shared, api e web
pnpm db:migrate     # aplica as migrations
pnpm dev            # shared (watch) + API em :3000 + web em :5173
```

- Web: http://localhost:5173 (o Vite encaminha `/api` para a API)
- API: http://localhost:3000/api/v1
- Documentação da API: http://localhost:3000/api/docs

## Comandos

| Comando                              | O que faz                                                        |
| ------------------------------------ | ---------------------------------------------------------------- |
| `pnpm dev`                           | Ambiente de desenvolvimento completo                             |
| `pnpm build`                         | Build de todos os pacotes                                        |
| `pnpm typecheck`                     | Verificação de tipos                                             |
| `pnpm lint` / `pnpm lint:fix`        | ESLint (zero avisos)                                             |
| `pnpm format` / `pnpm format:check`  | Prettier                                                         |
| `pnpm test`                          | Testes unitários (shared, api, web)                              |
| `pnpm test:integration`              | API + PostgreSQL real (banco `*_test`)                           |
| `pnpm test:e2e`                      | Playwright (desktop e celular) com verificação de acessibilidade |
| `pnpm db:migrate` / `pnpm db:revert` | Aplica / reverte a última migration (requer `pnpm build`)        |
| `pnpm verify`                        | lint + formatação + tipos + build + testes unitários             |

## Estrutura

```
apps/
  api/        NestJS: src/{common,config,database,modules}, test/ (integração)
  web/        React: src/{components,features,lib,pages,providers,routes,styles}, e2e/
packages/
  shared/     Zod, contratos, dinheiro e datas
  config/     tsconfig base compartilhado
docs/         Documentação do projeto
infra/        Scripts de infraestrutura (PostgreSQL)
.github/      CI
```

## Publicação

`Dockerfile` único (web + API) no Railway: [docs/DEPLOY.md](docs/DEPLOY.md).

## Desenvolvimento

Leia [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) e [CLAUDE.md](CLAUDE.md). Requisitos e rastreabilidade: [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md). Planejamento aprovado: [docs/ETAPA_1_PLANEJAMENTO.md](docs/ETAPA_1_PLANEJAMENTO.md).
