# CLAUDE.md — Instruções permanentes do projeto Opelaris

## Contexto

Opelaris ("Seu norte financeiro") é um SaaS de gestão financeira pessoal, pt-BR, BRL, fuso America/Sao_Paulo, web responsivo, gratuito. Produto real (portfólio + uso pessoal + evolução comercial), não protótipo.

- Fonte de requisitos: `Opelaris_Documento_de_Projeto_v0.3.docx` (fora do repositório, na pasta OneDrive do PO) → resumida e rastreada em `docs/REQUIREMENTS.md`.
- Planejamento aprovado pelo PO (Frederico Rufino) em 14/12/2026: `docs/ETAPA_1_PLANEJAMENTO.md`, incluindo as respostas recomendadas Q-1…Q-12.
- Princípio: **sofisticado por dentro, simples por fora**. Usabilidade > estética.

## Arquitetura

Monorepo pnpm: `apps/api` (NestJS monólito modular), `apps/web` (React SPA), `packages/shared` (Zod, contratos, dinheiro, datas), `packages/config` (tsconfig). Detalhes: `docs/ARCHITECTURE.md`.

## Regras essenciais (não negociáveis)

1. **Dinheiro em centavos inteiros** (`bigint` no banco, `number` inteiro seguro no TS). Nunca float para cálculo. Use `@opelaris/shared` (`splitInstallments`, `parseBRL`, `formatBRL`).
2. **Saldo nunca é armazenado**: é saldo inicial + Σ `account_entries` (ledger imutável). Estorno = entrada compensatória.
3. **Isolamento**: `workspace_id` vem só do token. Toda consulta filtra por workspace. Recurso de outro workspace → 404.
4. **Regras de negócio só no backend.** O frontend valida formato e exibe.
5. **Operações financeiras relacionadas em uma transação**; travar linha de origem (`FOR UPDATE`) antes de liquidar/estornar.
6. **Migrations sempre**; `synchronize` nunca. Toda migration precisa de `down` funcional (o teste de integração reverte e reaplica todas).
7. Respostas de erro: `{ error: { code, message, details? } }` com mensagem em pt-BR; use `AppException`.
8. Logs sem senha, token, cookie ou dados financeiros.
9. Não implementar nada fora do escopo aprovado sem autorização do PO. Dúvida de regra de negócio → perguntar.
10. Não declarar teste aprovado sem executá-lo; nunca ignorar teste falhando.

## Padrões de código

- Inglês para código (arquivos kebab-case, classes PascalCase); **pt-BR** em todo texto visível ao usuário.
- TypeScript strict; sem `any` desnecessário; sem `dangerouslySetInnerHTML`.
- API ESM (NestJS 12): imports relativos com extensão `.js`; classes injetadas importadas como valor.
- Validação: esquemas Zod em `packages/shared` + `ZodValidationPipe` na API + mesmos esquemas no React Hook Form.
- Web: organização por `features/<domínio>/{api,components,pages}`; dados via TanStack Query; HTTP só por `lib/http.ts`.
- Rotas web com `lazy` (code splitting).

## Comandos

`pnpm dev` · `pnpm build` · `pnpm typecheck` · `pnpm lint` · `pnpm format` · `pnpm test` · `pnpm test:integration` · `pnpm test:e2e` · `pnpm db:migrate` · `pnpm db:revert` · `pnpm verify`

## Ambiente (Windows do PO)

- Projeto em `D:\Programação\Projetos\opelaris` (fora do OneDrive de propósito).
- PostgreSQL nativo (sem Docker na máquina); `infra/postgres/init.sql` cria usuário e bancos.
- No PowerShell 5.1, `Set-Content` corrompe UTF-8: edite arquivos com as ferramentas de edição ou Node, nunca com `Set-Content`.
- pnpm 12 bloqueia pacotes publicados há menos de 1 dia e scripts de instalação não aprovados (`allowBuilds` em `pnpm-workspace.yaml`).

## Processo

Etapas incrementais (ver `docs/ROADMAP.md`). Ao fim de cada etapa: rodar lint, typecheck, build e todos os testes; atualizar `docs/PROGRESS.md`, `docs/DECISIONS.md` e a matriz de `docs/REQUIREMENTS.md`; apresentar o relatório de 12 itens ao PO. Commits/push/publicação só com autorização.
