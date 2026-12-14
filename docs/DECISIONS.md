# Registro de decisões (ADR)

Formato: contexto → decisão → justificativa → consequências. Decisões de negócio aprovadas pelo PO estão em `ETAPA_1_PLANEJAMENTO.md` (Q-1…Q-12, aprovadas em 14/12/2026 junto com o planejamento).

## ADR-001 — NestJS em vez de Express (aprovado pelo PO, Q-11)

**Contexto:** o documento v0.3 cita Express; o prompt de desenvolvimento pede NestJS. **Decisão:** NestJS 12. **Justificativa:** módulos, injeção de dependências, guards, Swagger e testes nativos sustentam o monólito modular. **Consequência:** o documento oficial deve ser atualizado na próxima revisão.

## ADR-002 — Zod como fonte única de validação (aprovado, Q-11)

Esquemas em `packages/shared`, usados no React Hook Form e no `ZodValidationPipe` da API. **Desvio do plano:** o plano previa a biblioteca `nestjs-zod`, mas a versão atual (5.6) ainda não suporta NestJS 12 / @nestjs/swagger 12. Foi feito um pipe próprio (~30 linhas, testado). A documentação Swagger de corpos Zod será gerada com `z.toJSONSchema` na Etapa 4.

## ADR-003 — Vitest também na API (desvio do plano D-3)

**Contexto:** o plano previa Jest na API. O NestJS 12 é **ESM puro**, e o Jest ainda depende de modo experimental para ESM. **Decisão:** Vitest em todo o monorepo, com `unplugin-swc` na API para emitir metadados de decorators. Supertest continua nos testes de integração. **Consequência:** uma ferramenta de testes só; Jest sai da stack.

## ADR-004 — TypeScript 6.0 (e não 7.0)

O TypeScript 7 (compilador nativo) já é a versão `latest`, mas `typescript-eslint` (<6.1) e `@nestjs/cli` (~6.0) ainda não o suportam. Usar 6.0.3 até o ecossistema acompanhar.

## ADR-005 — Projeto fora do OneDrive

Código em `C:\dev\opelaris`; o OneDrive quebra instalações pnpm (junctions + milhares de arquivos). Decidido pelo PO em 14/12/2026.

## ADR-006 — PostgreSQL nativo no desenvolvimento local

A máquina do PO não tem Docker. PostgreSQL nativo + `infra/postgres/init.sql`. O `docker-compose.yml` continua disponível e o CI usa o serviço PostgreSQL 19 do GitHub Actions.

## ADR-007 — Executor de migrations próprio sobre o build compilado

`node dist/database/migrate.js up|down|status` usa a mesma configuração da aplicação, sem ts-node (evita problemas de ESM + decorators). Migrations listadas explicitamente (sem glob).

## ADR-008 — Ledger imutável por conta; saldo derivado

Aprovado na Etapa 1 (§7). Toda mudança de saldo gera `account_entry`; estorno gera entrada compensatória; saldo = inicial + Σ entradas.

## ADR-009 — Faturas sem job de fechamento

Fatura criada sob demanda (único por cartão + mês); aberta/fechada/vencida/paga derivadas de datas e pagamentos.

## ADR-010 — Erros padronizados em pt-BR

`AppException(code, message, status, details)` + filtro global. Exceções do framework (mensagens técnicas em inglês) e erros de middlewares (http-errors) são traduzidas para mensagens padrão; 5xx nunca expõem detalhes.

## ADR-011 — Validação de corpo com status 400

Erros de formato/validação usam 400 `VALIDATION_ERROR` com `details[]` por campo; 422 fica reservado para regras de negócio violadas com dados bem formados.

## ADR-012 — Política de cadeia de suprimentos do pnpm

Mantida a regra do pnpm 12 de não instalar versões publicadas há menos de 1 dia (vite 8.4.3 e prettier 3.10.3 foram trocados por 8.4.2 e 3.10.2). Scripts de instalação só para pacotes aprovados em `allowBuilds` (`@swc/core` sim; `@scarf/scarf`, telemetria, não).

## ADR-013 — Fonte Inter servida localmente

`@fontsource-variable/inter` empacotada no build (sem CDN externo): desempenho e privacidade (LGPD).

## ADR-014 — PostgreSQL 19

O PO instalou o PostgreSQL 19 localmente (o plano citava 17). CI e `docker-compose.yml` passaram a usar `postgres:19-alpine`, para testar na mesma versão do desenvolvimento. A partir da versão 18, a imagem oficial guarda os dados em `/var/lib/postgresql` (volume do Compose ajustado). Nada no modelo depende de recursos exclusivos do 19.

## ADR-015 — shadcn/ui sobre Radix como base de componentes

Componentes copiados para o repositório (`components/ui`), não uma dependência fechada: acessibilidade do Radix (foco, teclado, ARIA) e liberdade para ajustar. Ajustes: alvos de 44 px em toque, anel de foco 70%, imports para `@/lib/cn`. Tema próprio (`ThemeProvider`) no lugar do next-themes (que é voltado ao Next.js).

## ADR-016 — Paleta de gráficos validada

Categóricas na ordem da paleta de referência da skill de visualização (aprovada nas verificações de daltonismo nos dois temas). Receitas/despesas: verde da marca + laranja (#E0601E claro / #E76624 escuro), escolhidos por passarem em todas as verificações; vermelho fica reservado a erro/excesso. Máximo de 8 cores + "Outras".

## ADR-017 — Gráficos sem camada de teclado do Recharts

O Recharts 3 torna o SVG focável. Como o gráfico é decorativo para tecnologias assistivas (`aria-hidden`), isso criaria foco "invisível" (violação axe). Alternativa acessível: lista com valores (rosca) e botão "Ver tabela" em todo gráfico.

## ADR-018 — Valor em reais no estilo calculadora

`MoneyInput` trabalha só com centavos inteiros: cada dígito entra pela direita (padrão de bancos digitais brasileiros), teclado numérico no celular, colar "1.250,90" convertido por `parseBRL`. Nenhum ponto flutuante.

## ADR-019 — Áreas futuras com página "Em construção"

Rotas do menu já existem para a navegação ser testável, mas mostram somente o aviso com a etapa de entrega — sem dados fictícios e sem botões que não funcionam. A galeria `/design` usa valores ilustrativos rotulados e só existe em desenvolvimento.

## ADR-020 — Situação de limites e metas vem da API

`BudgetProgress` recebe situação (dentro, atenção, atingido, excedido, em andamento, atingida) e saldo calculados pelo backend (regra 4 do CLAUDE.md); o componente só apresenta.
