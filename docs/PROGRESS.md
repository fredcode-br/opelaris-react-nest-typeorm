# Progresso

Última atualização: 14/12/2026 — fim da Etapa 3.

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

### Etapa 3 — Design system e estrutura visual ✅

- Tokens claro/escuro no padrão shadcn, tema Claro/Escuro/Automático persistido e sem piscar; paleta de gráficos validada para daltonismo e contraste.
- 26 componentes base (shadcn/ui + Radix) ajustados para toque e foco; componentes do domínio: `MoneyValue`, `MoneyInput` (estilo calculadora), `BudgetProgress`, `StatusBadge`, `KpiCard`, `CategoryIcon`, `PeriodPicker`, `DataTable` + `Pagination`, `EmptyState`, `ErrorState`, `PageHeader`, `FormField`.
- Layout autenticado: barra lateral recolhível (persistida), cabeçalho, menu da conta, navegação inferior no celular com "+" central e "Mais", lançamento rápido (opções "Em breve" até as Etapas 5–6), link "Pular para o conteúdo".
- Rotas: Início, Movimentações, Contas, Cartões, Gastos, Planejamento (páginas "Em construção" com a etapa de entrega), Configurações → Aparência (funcional), 404; galeria `/design` só em desenvolvimento.
- Padrões de formulário (RHF + Zod), tabela responsiva e gráficos (rosca, barras, saldo realizado × previsto) com alternativa em tabela.
- `@opelaris/shared`: `shiftYearMonth`, `currentYearMonth`. Web: 502/503/504 sem corpo padrão → "servidor indisponível".
- Testes: web 36 unitários/componentes; E2E 36 (+4 ignorados por dispositivo) incluindo axe nos dois temas.

## Em andamento

Nada.

## Pendências

| #   | Pendência                                                                | Motivo                                                         | Ação                                                                  |
| --- | ------------------------------------------------------------------------ | -------------------------------------------------------------- | --------------------------------------------------------------------- |
| P-2 | CI nunca executado                                                       | Repositório ainda não está no GitHub (push só com autorização) | Criar repositório e enviar quando o PO autorizar                      |
| P-3 | `docker-compose.yml` não validado localmente                             | Sem Docker na máquina                                          | Validado indiretamente pelo CI (mesma imagem) ou quando houver Docker |
| P-4 | Dockerfiles de produção da API e da web                                  | Dependem do destino de hospedagem                              | Etapa 9                                                               |
| P-5 | Atualizar o documento oficial v0.3 (Express → NestJS, decisões Q-1…Q-12) | Documento é do PO                                              | Próxima revisão do documento                                          |
| P-7 | Opções do lançamento rápido desabilitadas ("Em breve")                   | Formulários dependem dos módulos financeiros                   | Etapas 5 e 6                                                          |

## Problemas identificados

- shadcn CLI adicionou um pacote npm inexistente "cn" e o next-themes: removidos (imports para `@/lib/cn`; tema próprio).
- Vite 8 bloqueia dois servidores de desenvolvimento do mesmo projeto: E2E usa `--bypass-lock` (porta própria).
- axe encontrou: SVG do Recharts focável dentro de área oculta, `aria-label` em `div` sem papel e etiquetas de situação com contraste < 4,5:1 — todos corrigidos.

- PowerShell 5.1 corrompe acentos ao gravar com `Set-Content` (corrigido; regra registrada no CLAUDE.md).
- `nestjs-zod` sem suporte ao NestJS 12 → pipe próprio (ADR-002).
- Jest × ESM do NestJS 12 → Vitest na API (ADR-003).

## Próximas etapas

1. Etapa 4 — Autenticação e usuários.

## Histórico

- 14/12/2026: P-6 resolvida — marca (estrela Polaris) aprovada pelo PO.
- 14/12/2026: P-1 resolvida — PostgreSQL 19 instalado; migrations e testes de integração executados com sucesso. CI e Docker Compose alinhados ao PostgreSQL 19 (ADR-014).
