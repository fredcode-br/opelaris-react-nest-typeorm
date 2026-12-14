# Guia de desenvolvimento

## Primeira execução

1. Pré-requisitos: Node 24.11+, pnpm 12, PostgreSQL 19 (nativo ou Docker), Git.
2. `pnpm install`
3. `Copy-Item .env.example .env`
4. Banco: `psql -U postgres -f infra/postgres/init.sql` (nativo) ou `docker compose up -d`.
5. `pnpm build` → `pnpm db:migrate` → `pnpm dev`.

## Fluxo de trabalho

- Antes de concluir qualquer tarefa: `pnpm verify` e, se tocar a API/banco, `pnpm test:integration`; se tocar telas, `pnpm test:e2e`.
- Mudou o esquema? Crie migration com `up` e `down`, registre em `migrations/index.ts`, rode `pnpm test:integration` (aplica, reverte e reaplica).
- Nova regra de negócio: teste unitário no service + teste de integração do endpoint + atualizar `REQUIREMENTS.md`.
- Nova tela: estados de carregamento, vazio e erro; teste de componente; cenário E2E nas jornadas principais.

## Convenções

- Branches: `feat/…`, `fix/…`, `docs/…`, `chore/…`. Commits no formato Conventional Commits, em português.
- Arquivos em kebab-case; testes ao lado do código (`*.spec.ts` na API, `*.test.ts(x)` em web/shared); integração em `apps/api/test/*.integration.spec.ts`; E2E em `apps/web/e2e/`.
- Textos de interface em pt-BR, simples e sem jargão financeiro desnecessário.

## Dicas no Windows

- Prefira o terminal com Git Bash ou PowerShell 7 para scripts; no PowerShell 5.1 não use `Set-Content` em arquivos UTF-8.
- Mantenha o projeto fora do OneDrive (sincronizar `node_modules` quebra o pnpm).

## E-mails em desenvolvimento

Com `MAIL_TRANSPORT=file` (padrão), cada e-mail vira um arquivo `.eml` em `apps/api/.data/outbox/` — abra no cliente de e-mail ou copie o link (`…#token=…`). A pasta `.data/` (e-mails e fotos de perfil) não vai para o git.

## Variáveis de ambiente

Documentadas em `.env.example`. A API valida tudo na inicialização (`apps/api/src/config/env.ts`) e falha com o nome da variável inválida, sem mostrar o valor.
