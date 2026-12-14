# Progresso

Última atualização: 14/12/2026 — fim da Etapa 2.

## Concluído

### Etapa 1 — Análise e planejamento ✅

Planejamento (`ETAPA_1_PLANEJAMENTO.md`) aprovado pelo PO em 14/12/2026, com as recomendações das perguntas Q-1…Q-12.

### Etapa 2 — Fundação do projeto ✅

- Monorepo pnpm (`apps/api`, `apps/web`, `packages/shared`, `packages/config`), git na branch `main` (commit inicial `8ba2bd4`).
- PostgreSQL 19 nativo configurado (`opelaris` e `opelaris_test`); migration inicial aplicada no banco de desenvolvimento; 7/7 testes de integração e 8/8 E2E com a API real passando.
- `@opelaris/shared`: dinheiro em centavos (`formatBRL`, `parseBRL`, `splitInstallments`, `sumCents`), datas financeiras (`dateWithClampedDay`, `parseIsoDate`, `todayInTimezone`), esquemas Zod comuns, contratos de erro e saúde.
- API NestJS 12: configuração validada, TypeORM + migration inicial, executor de migrations, health check com banco, erros padronizados em pt-BR, pipe Zod, logs pino com redação, helmet, CORS, rate limit, limite de corpo, Swagger.
- Web React 19 + Vite 8 + Tailwind 4: tokens iniciais (claro/escuro), cliente HTTP, TanStack Query, rotas lazy, página inicial com status real da API, página 404.
- Qualidade: ESLint (strict), Prettier, Vitest, Supertest, Playwright + axe; CI no GitHub Actions.
- Infra: `.env.example`, `infra/postgres/init.sql`, `docker-compose.yml`.
- Documentação: README, CLAUDE.md e os 11 documentos de `docs/`.

## Em andamento

Nada.

## Pendências

| #   | Pendência                                                                | Motivo                                                         | Ação                                                                  |
| --- | ------------------------------------------------------------------------ | -------------------------------------------------------------- | --------------------------------------------------------------------- |
| P-2 | CI nunca executado                                                       | Repositório ainda não está no GitHub (push só com autorização) | Criar repositório e enviar quando o PO autorizar                      |
| P-3 | `docker-compose.yml` não validado localmente                             | Sem Docker na máquina                                          | Validado indiretamente pelo CI (mesma imagem) ou quando houver Docker |
| P-4 | Dockerfiles de produção da API e da web                                  | Dependem do destino de hospedagem                              | Etapa 9                                                               |
| P-5 | Atualizar o documento oficial v0.3 (Express → NestJS, decisões Q-1…Q-12) | Documento é do PO                                              | Próxima revisão do documento                                          |

## Problemas identificados

- PowerShell 5.1 corrompe acentos ao gravar com `Set-Content` (corrigido; regra registrada no CLAUDE.md).
- `nestjs-zod` sem suporte ao NestJS 12 → pipe próprio (ADR-002).
- Jest × ESM do NestJS 12 → Vitest na API (ADR-003).

## Próximas etapas

1. Etapa 3 — Design system e estrutura visual.

## Histórico

- 14/12/2026: P-1 resolvida — PostgreSQL 19 instalado; migrations e testes de integração executados com sucesso. CI e Docker Compose alinhados ao PostgreSQL 19 (ADR-014).
