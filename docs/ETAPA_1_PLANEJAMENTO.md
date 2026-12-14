# Opelaris — Etapa 1: Análise e Planejamento

> **Status:** aguardando aprovação do Product Owner (Frederico Rufino)
> **Base:** `Opelaris_Documento_de_Projeto_v0.3.docx` (lido integralmente: seções 1 a 10, tabelas LR001–LR013, RF001–RF135, RNF001–RNF006, RN001–RN034, US001–US015, UC001–UC007, CT001–CT019) + prompt de desenvolvimento.
> **Data:** 14/12/2026
> Nenhum código foi escrito. A implementação começa somente após a aprovação.

Convenções deste documento: **[DOC]** = vem do documento oficial; **[PROMPT]** = vem do prompt de desenvolvimento; **[PROPOSTA]** = decisão minha, sujeita à sua aprovação; **[PERGUNTA]** = decisão de negócio que precisa de você.

---

## 1. Entendimento do projeto

O Opelaris ("Opes" + "Polaris" — _Seu norte financeiro_) é um SaaS web responsivo, gratuito, pt-BR/BRL/America/Sao_Paulo, para pessoas físicas registrarem **manualmente** suas finanças e entenderem para onde o dinheiro vai, o que está por vir e se estão dentro do planejado.

O núcleo do produto não é "mais um CRUD de lançamentos", e sim três perguntas que o usuário deve responder em segundos:

1. **Quanto eu tenho e quanto terei?** — saldos por conta, previsão de saldo, vencimentos.
2. **Onde estou gastando?** — consolidação por categoria/subcategoria sem dupla contagem, inclusive com cartão de crédito.
3. **Estou dentro do plano?** — limites mensais de despesa e metas mensais de receita por categoria.

A complexidade financeira real (liquidações parciais, faturas, ciclos, parcelas com centavos distribuídos, estornos, competência do cartão × caixa) fica **dentro** do sistema; para fora, formulários curtos, valores padrão inteligentes e linguagem simples. O ambiente demonstrativo individual (dados fictícios, 24 h) permite que recrutadores e visitantes usem o produto real sem cadastro.

---

## 2. Análise dos requisitos

### 2.1 Visão consolidada

| Bloco                                                                 | Origem                             | Entrega                                |
| --------------------------------------------------------------------- | ---------------------------------- | -------------------------------------- |
| Usuários, autenticação, perfil, sessão persistente, exclusão de conta | LR001 / RF001, RF002, RF129, RF130 | MVP                                    |
| Ambiente demonstrativo                                                | RF131, RN031                       | MVP                                    |
| Contas financeiras e extrato                                          | LR002 / RF003, RF012–RF019         | MVP                                    |
| Categorias + 1 nível de subcategoria + consolidação                   | LR003 / RF004, RF020–RF027, RF133  | MVP (RF022 marcado Posterior — ver §5) |
| Receitas e despesas (pendente/liquidação parcial/atraso)              | LR004 / RF005, RF028–RF038         | MVP                                    |
| Transferências (atômicas, agendadas, tarifa vinculada)                | LR005 / RF006, RF039–RF049         | MVP                                    |
| Dashboard com previsão e planejamento                                 | LR006 / RF007, RF050–RF061, RF135  | MVP (RF062 personalização: Posterior)  |
| Cartões de crédito                                                    | LR007 / RF063–RF072                | MVP                                    |
| Faturas                                                               | LR008 / RF073–RF082                | MVP                                    |
| Parcelamentos                                                         | LR009 / RF083–RF093                | MVP                                    |
| Limites de despesas e metas de receitas                               | LR011 / RF104–RF111, RF134         | MVP                                    |
| Recorrências                                                          | LR010 / RF094–RF103                | Posterior                              |
| Metas financeiras (reserva)                                           | LR012 / RF112–RF122                | Posterior                              |
| Relatórios e exportação CSV/PDF                                       | LR013 / RF123–RF128                | Posterior                              |
| 2FA                                                                   | RF132                              | Posterior                              |

### 2.2 Regras de negócio críticas (as que mais afetam a modelagem)

- **Saldo = saldo inicial + somente valores efetivados** (RF031). Pendências nunca alteram saldo (RN008).
- **Liquidação parcial**: cada pagamento/recebimento é um registro próprio (valor + data); o lançamento segue _pendente_ até quitar (RN018).
- **Transferências** não são receita nem despesa (RN001); débito e crédito atômicos (RN010); tarifa = despesa separada vinculada (RN019).
- **Cartão**: compra não reduz saldo bancário (RN002); compromete o limite pelo valor integral (RF087); despesa reconhecida **por parcela no mês de vencimento da fatura** (RN021); pagamento de fatura reduz saldo mas **não** é despesa (RN004, RN005); fluxo de caixa usa o pagamento real (RN021).
- **Ciclo**: compra no dia do fechamento vai para o próximo ciclo; dia inexistente → último dia do mês (RN022); mudança de ciclo só afeta faturas futuras (RN023).
- **Parcelas**: soma exata; centavos restantes nas primeiras parcelas (RN007, RN025).
- **Estornos/cancelamentos preservam histórico** (RN013); estornos de cartão são créditos vinculados (RN025).
- **Consolidação de categoria**: superior = lançamentos diretos + subcategorias, sem duplicidade (RN027, RN034, US014).
- **Limites/metas**: positivos, únicos por categoria+tipo+mês, não bloqueiam lançamentos nem alteram saldo (RN032); alertas 80%/100% (RF107).
- **Meta de receita**: só o recebido compõe o realizado; pendente aparece como previsão; transferências/cancelamentos não contam; estornos reduzem (RN033).
- **Projeção** = saldo atual + entradas futuras − saídas futuras, sem transferências internas e sem duplicar fatura × parcelas (RN020).
- **Dinheiro**: nunca ponto flutuante binário (RN014) → centavos inteiros.

### 2.3 Requisitos não funcionais com critério verificável (RNF001–RNF006, doc §4.3)

Sem rolagem horizontal a partir de 360 px; teclado + WCAG 2.2 AA; Argon2id; sessões revogáveis; autorização por ambiente em toda operação; HTTPS em produção; validação no cliente e no servidor; erros padronizados sem stack trace; centavos inteiros; transações e testes de concorrência; logs sem senha/token/dados financeiros; LGPD; OpenAPI, lint, CI; **p95 ≤ 500 ms em CRUD** no cenário de teste.

---

## 3. Escopo do MVP

Fiel ao doc §2.1 e §3.5 (10 de 13 módulos: LR001–LR009 e LR011), mais o que o prompt pede como suporte transversal:

1. Cadastro (nome, e-mail, telefone, senha), login, logout, "manter conectado", confirmação de e-mail não bloqueante, recuperação de senha por link, edição de perfil (nome, e-mail, senha, foto), exclusão de conta, gestão de sessões.
2. Ambiente demonstrativo individual, temporário (24 h), com dados fictícios editáveis e limpeza automática.
3. Contas financeiras (6 tipos), saldo inicial imutável, ajustes com justificativa, arquivamento, exclusão condicionada, extrato filtrável.
4. Categorias padrão criadas no cadastro, subcategorias (1 nível), arquivamento/reclassificação, "Outros" obrigatório.
5. Receitas e despesas: futuras, pendentes, pagas/recebidas, parciais, canceladas, estornadas; duplicar; pesquisar; filtrar; paginar; atraso calculado.
6. Transferências: imediatas ou agendadas (confirmação manual), tarifa vinculada, estorno.
7. Cartões, compras à vista/parceladas, faturas automáticas por ciclo, pagamento integral/parcial/antecipado, encargos manuais, estornos/créditos, antecipação de parcelas.
8. Controle de gastos por categoria e subcategoria (rosca + lista + detalhamento + comparação entre períodos).
9. Limites mensais de despesa e metas mensais de receita por categoria, com renovação, histórico, barras de progresso e alertas 80%/100%.
10. Dashboard: indicadores, evolução, comparação, previsão em horizonte selecionável, vencimentos, 5 recentes, atalhos (receita, despesa, transferência, compra), planejamento.
11. Configurações (mínimo transversal): perfil, segurança/sessões, tema claro/escuro, exclusão de conta. **[PROPOSTA]** — ver §5, item I-12.

---

## 4. Funcionalidades para versões futuras

Conforme doc §2.2 e marcações "Posterior":

| Versão         | Itens                                                                                                       |
| -------------- | ----------------------------------------------------------------------------------------------------------- |
| V1.1           | Recorrências (LR010, RF094–RF103)                                                                           |
| V1.2           | Metas financeiras / reservas (LR012, RF112–RF122, RN028)                                                    |
| V1.3           | Relatórios avançados e exportação CSV/PDF (LR013, RF123–RF128)                                              |
| V1.4           | 2FA (RF132); personalização do dashboard (RF062)                                                            |
| Futuro         | Inteligência artificial; finanças compartilhadas (o modelo já nasce com `Workspace`/`Membership` para isso) |
| Fora de escopo | Gestão empresarial, integração bancária automática, compartilhamento de ambientes (doc §2.3)                |

---

## 5. Inconsistências e lacunas encontradas

### 5.1 Divergências entre documento e prompt

| #   | Divergência                                                                                              | Recomendação                                                                                                                                                                                          |
| --- | -------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D-1 | **Backend**: doc §8/§8.2 diz **Express**; o prompt diz **NestJS**.                                       | **NestJS** (prompt é posterior e explícito; módulos, DI, guards, Swagger e testes nativos favorecem o monólito modular). Precisa do seu "ok" porque altera o documento oficial.                       |
| D-2 | **Validação**: doc RNF003 exige **Zod no cliente e no servidor**; o padrão NestJS é class-validator.     | Esquemas **Zod em `packages/shared`**, usados pelo React Hook Form e por um pipe de validação no NestJS (`nestjs-zod`, que também gera o Swagger). Uma única fonte de verdade para regras de formato. |
| D-3 | **Testes**: doc cita Vitest + Supertest + Playwright; prompt cita também Jest.                           | **Vitest** no web e no `shared`; **Jest + Supertest** na API (nativo do NestJS, evita configuração extra de decorators); **Playwright** para E2E.                                                     |
| D-4 | Prompt lista Recorrências, Metas financeiras e Relatórios entre os módulos; doc os marca como Posterior. | Mantidos como **Posterior** (o próprio prompt manda respeitar o escopo do doc).                                                                                                                       |
| D-5 | Prompt pede "Notificações" e "Configurações"; o doc não define esses módulos.                            | Notificações **in-app derivadas** (sem tabela própria no MVP): alertas de orçamento 80/100%, vencimentos próximos e atrasos. Sem e-mail/push de alerta. Configurações = item 11 do §3.                |

### 5.2 Inconsistências internas do documento

| #   | Inconsistência                                                                                                                                                                                                                                   | Proposta                                                                                                               |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| I-1 | **RF022** (personalizar nome, tipo, cor, ícone, descrição de categoria) está **Posterior**, mas RF021 (padrões editáveis), RF023 (subcategorias) e o controle por subcategoria são MVP — não há como criar subcategorias sem ao menos nomeá-las. | **[PERGUNTA]** Incluir RF022 completo no MVP (custo baixo)? Recomendo **sim**.                                         |
| I-2 | Status de lançamento é "pendente, pago, recebido, cancelado" (RF029), mas RF047, RN013, RN033 e o prompt falam em **estorno**. Não há status "estornado".                                                                                        | **[PERGUNTA]** ver Q-3.                                                                                                |
| I-3 | "Saldo inicial imutável" (RF015) × US002 "ajuste preserva histórico" × RN016 investimento por ajustes.                                                                                                                                           | Saldo inicial nunca muda; correções viram **ajustes** (entidade `Adjustment`, com justificativa, visíveis no extrato). |
| I-4 | RF130 lista edição de nome, e-mail, senha e foto — **telefone não**; RN030 diz "edição a validar".                                                                                                                                               | **[PERGUNTA]** Q-7.                                                                                                    |
| I-5 | RF105 omite "e tipo" na unicidade; LR011 e RN032 incluem.                                                                                                                                                                                        | Unicidade por **workspace + categoria + mês + tipo**.                                                                  |
| I-6 | RF124 omite "subcategoria" nos filtros de relatório; LR013 inclui.                                                                                                                                                                               | Incluir (é Posterior, sem impacto agora).                                                                              |
| I-7 | Tabela de levantamento marca LR001–LR013 como "Concluído", mas §2.4 diz aprovação pendente e "Versão do escopo 1.0" enquanto o doc é v0.3.                                                                                                       | Apenas registro. A aprovação deste planejamento vale como validação da v0.3.                                           |
| I-8 | RN015–RN034 estão marcadas como "propostas".                                                                                                                                                                                                     | **[PERGUNTA]** Confirma RN015–RN034 como regras vigentes? (Q-1)                                                        |

### 5.3 Lacunas (o documento não define)

| #    | Lacuna                                                                                                                            | Proposta                                                                                                                                                                                                                   |
| ---- | --------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| L-1  | **Data de referência** para "realizado" em lançamentos comuns (data do lançamento? data do pagamento?). RN021 só define o cartão. | **[PERGUNTA]** Q-2.                                                                                                                                                                                                        |
| L-2  | **Utilizado × comprometido** do limite de despesa (RF106) não está definido.                                                      | Utilizado = despesas liquidadas no mês + parcelas de cartão cuja fatura vence no mês (RN021) − créditos/estornos. Comprometido = despesas pendentes com vencimento no mês. Disponível = limite − utilizado − comprometido. |
| L-3  | Pagamento de fatura **acima do restante** e crédito excedente.                                                                    | **[PERGUNTA]** Q-8.                                                                                                                                                                                                        |
| L-4  | Estorno de compra cuja fatura já foi paga.                                                                                        | Crédito lançado na próxima fatura aberta (RN025 "crédito vinculado").                                                                                                                                                      |
| L-5  | Antecipação de parcelas (RF092): para qual fatura vão e como registrar desconto.                                                  | Parcelas antecipadas movem-se para a fatura aberta atual; desconto opcional registrado como crédito vinculado.                                                                                                             |
| L-6  | Categoria dos encargos de fatura e da tarifa de transferência.                                                                    | Categorias padrão de despesa "Tarifas bancárias" e "Juros e encargos".                                                                                                                                                     |
| L-7  | **Lista de categorias padrão** não existe no doc.                                                                                 | **[PERGUNTA]** Q-10 (proposta no §9.4).                                                                                                                                                                                    |
| L-8  | Limites/metas em **subcategoria**: permitido?                                                                                     | **[PERGUNTA]** Q-5.                                                                                                                                                                                                        |
| L-9  | Provedor de **e-mail** (confirmação/recuperação) e o que muda para quem não confirmou o e-mail.                                   | **[PERGUNTA]** Q-6. Dev: Mailpit no Docker.                                                                                                                                                                                |
| L-10 | Armazenamento da **foto de perfil**.                                                                                              | MVP: imagem redimensionada no servidor (≤ 256×256, ≤ 200 KB, WebP), atrás de um `StorageService`; local em dev, S3-compatível em produção. Decisão técnica de baixo impacto.                                               |
| L-11 | Exclusão de conta: imediata ou com carência? O que significam as "obrigações legais aplicáveis"?                                  | **[PERGUNTA]** Q-9.                                                                                                                                                                                                        |
| L-12 | Horizonte da previsão (RF056) "selecionável" sem opções.                                                                          | 30, 90, 180 e 365 dias (padrão: fim do mês atual + 30 dias).                                                                                                                                                               |
| L-13 | Demo: precisa cadastro? pode virar conta real? limite de criação?                                                                 | Sem cadastro, botão "Explorar demonstração"; não converte em conta real no MVP; rate limit por IP; RN031 (24 h).                                                                                                           |
| L-14 | "Histórico" de edições (RF033, RF046) — só armazenado ou visível ao usuário?                                                      | Armazenado em `audit_events`; visível na aba "Histórico" do detalhe do lançamento/transferência/fatura.                                                                                                                    |
| L-15 | Fatura **atrasada** não está nos status (RF075).                                                                                  | "Vencida" é condição calculada (como RF038), não status persistido.                                                                                                                                                        |
| L-16 | Política de privacidade e termos de uso (LGPD) não têm texto.                                                                     | Posso redigir rascunhos; recomenda-se revisão jurídica antes da publicação.                                                                                                                                                |
| L-17 | Hospedagem, domínio e provedor de produção.                                                                                       | Decidir na Etapa 9; a arquitetura fica agnóstica (contêineres).                                                                                                                                                            |

### 5.4 Ponto de atenção de UX (sem mudar regra)

RN021 faz uma compra no cartão em 20/12 com fatura vencendo em 10/01 contar como gasto de **janeiro**. É o correto para orçamento e evita dupla contagem, mas pode surpreender. A interface explicará isso com um texto curto no detalhe da compra ("Entra no orçamento de janeiro, mês do vencimento da fatura").

---

## 6. Stack tecnológica definitiva proposta

Versões serão confirmadas no registro npm no início da Etapa 2 (última estável compatível entre si); abaixo, as linhas principais.

| Camada        | Tecnologia                                                                                                                                                                                                                                                                                                          |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Runtime       | Node.js LTS (máquina atual: v26.13.0), **pnpm** workspaces (precisa instalar)                                                                                                                                                                                                                                       |
| Frontend      | React 19, TypeScript (strict), Vite, Tailwind CSS v4, shadcn/ui (Radix), Lucide React, React Router, TanStack Query v5, React Hook Form, Zod, Recharts, `@fontsource-variable/inter` (fonte local, sem CDN externo — LGPD)                                                                                          |
| Backend       | NestJS 11, TypeScript (strict), TypeORM 0.3 (migrations, sem `synchronize` fora de testes), PostgreSQL 17+, `nestjs-zod`, `@nestjs/swagger`, `@nestjs/jwt`, `@nestjs/throttler`, `@nestjs/schedule` (limpeza da demo), `helmet`, `argon2` (Argon2id), `nestjs-pino` (logs estruturados com redação), `sharp` (foto) |
| Compartilhado | `packages/shared`: esquemas Zod, tipos de contrato, utilitários de dinheiro e datas; `packages/config`: tsconfig, ESLint, Prettier                                                                                                                                                                                  |
| Qualidade     | ESLint (flat config), Prettier, Vitest + Testing Library, Jest + Supertest, Playwright + `@axe-core/playwright`                                                                                                                                                                                                     |
| Infra         | Docker + Docker Compose (postgres, postgres-test, mailpit, api, web), GitHub Actions (lint, typecheck, testes, build)                                                                                                                                                                                               |

**Pré-requisitos ausentes na máquina**: `pnpm` e `Docker Desktop`. Serão necessários na Etapa 2 (eu indico os comandos; a instalação do Docker Desktop é sua).

Datas: biblioteca leve (`date-fns` + `@date-fns/tz`) para ciclos de fatura e fuso — decisão de baixo impacto.

---

## 7. Arquitetura proposta

```
Navegador (React SPA)
   │  HTTPS · Authorization: Bearer <access token> · cookie HttpOnly só para /auth/refresh
   ▼
API NestJS /api/v1  ── helmet · CORS restrito · rate limit · pipe Zod · filtro global de erros
   │
   ├── Guards: JwtAuthGuard → WorkspaceGuard (workspace do token, nunca do cliente)
   ├── Controllers (DTO de entrada/saída — entidades nunca expostas)
   ├── Services de domínio (regras + transações com QueryRunner)
   ├── Repositórios TypeORM (sempre filtrados por workspace_id)
   ▼
PostgreSQL (constraints, índices, CHECKs, FKs)
```

Princípios:

- **Monólito modular**: um módulo Nest por domínio, comunicação via services exportados; nada de microsserviços.
- **Livro-razão por conta (ledger)** — decisão central: todo evento que mexe em saldo (liquidação, perna de transferência, ajuste, pagamento de fatura e seus estornos) gera um `account_entry` **imutável** com valor assinado em centavos. Saldo = saldo inicial + Σ entradas. Estorno = entrada compensatória. Benefícios: extrato é uma consulta simples, histórico é preservado por construção, saldo **não é armazenado** (não há como divergir), concorrência fica restrita a travas na linha do documento de origem.
- **Edição de valores já efetivados**: o usuário edita normalmente; internamente o sistema gera entrada compensatória + nova entrada e registra auditoria ("sofisticado por dentro, simples por fora").
- **Faturas sem job de fechamento**: a fatura é criada sob demanda (upsert único por cartão + mês de referência) quando a primeira compra cai no ciclo; "aberta/fechada" é derivada de hoje × data de fechamento; "parcialmente paga/paga" derivada de pagamentos. Atende "geração e fechamento automáticos" (RF073, RF077) sem scheduler.
- **Analytics a partir de uma visão de fatos**: uma view SQL `expense_income_facts` une liquidações de lançamentos e parcelas de cartão (com a data de reconhecimento já resolvida pelas regras RN021/L-1), alimentando categorias, orçamentos, metas e dashboard. Uma única regra, um único lugar — evita dupla contagem.
- **Concorrência (RN011)**: `SELECT … FOR UPDATE` na linha do lançamento/fatura/parcelamento antes de liquidar/estornar; coluna `version` para lock otimista em edições.
- **Frontend sem regra financeira**: o cliente valida formato (Zod) e exibe; todos os cálculos vêm da API.

ADRs registrados em `docs/DECISIONS.md` a partir da Etapa 2.

---

## 8. Estrutura de pastas

```
opelaris/
├── apps/
│   ├── web/src/
│   │   ├── assets/  components/ui/ (shadcn)  components/ (compostos)
│   │   ├── features/            # auth, accounts, categories, transactions, transfers,
│   │   │   └── <feature>/       # cards, invoices, budgets, dashboard, demo, settings
│   │   │       ├── api/         # hooks TanStack Query + chamadas
│   │   │       ├── components/
│   │   │       └── pages/
│   │   ├── hooks/  layouts/  lib/ (http, query client, formatters)
│   │   ├── providers/  routes/ (lazy por rota)  styles/ (tokens)  types/  utils/
│   └── api/src/
│       ├── common/              # guards, filtros, pipes, decorators, interceptors, money
│       ├── config/              # validação de env com Zod
│       ├── database/{migrations,seeds,data-source.ts}
│       ├── modules/
│       │   ├── auth/  users/  workspaces/  sessions/  mail/  storage/
│       │   ├── accounts/  ledger/  categories/  transactions/  transfers/
│       │   ├── credit-cards/  invoices/  installments/ (compras + parcelas)
│       │   ├── budgets/          # limites de despesa e metas de receita (LR011)
│       │   ├── dashboard/  audit/  demo/
│       │   └── (posterior) recurrences/  goals/  reports/
│       ├── app.module.ts
│       └── main.ts
├── packages/
│   ├── shared/src/{schemas,contracts,money,dates}
│   └── config/{tsconfig,eslint,prettier}
├── e2e/                         # Playwright
├── docs/                        # 13 documentos exigidos + este planejamento
├── infra/                       # Dockerfiles, nginx, scripts
├── .github/workflows/ci.yml
├── docker-compose.yml  .env.example  pnpm-workspace.yaml  package.json
├── CLAUDE.md  README.md
```

Diferenças em relação à sugestão do prompt: `income-goals` foi fundido em `budgets` (o doc trata limite e meta de receita como a **mesma entidade** `Budget` com `tipo` — §8.3, RF104); `goals/` fica para metas de reserva (Posterior). Acrescentados `workspaces`, `sessions`, `ledger`, `audit`, `mail`, `storage`. `reports/` só no Posterior.

---

## 9. Modelagem inicial do banco de dados

Convenções: PK `uuid`; valores em **`bigint` centavos** (`*_cents`), com transformer TypeORM que converte para `number` e rejeita valores fora de `Number.MAX_SAFE_INTEGER`; datas financeiras como `date` (local, fuso do usuário); instantes como `timestamptz` (UTC); `created_at/updated_at`; `version` em entidades editáveis; **`workspace_id` em toda tabela de domínio**, com índice composto começando por ele.

### 9.1 Identidade e acesso

| Tabela         | Campos principais                                                                                                                                                 | Restrições                                    |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| `users`        | full_name, email (citext), phone, password_hash, email_verified_at, avatar_key, timezone (default America/Sao_Paulo), theme, is_demo, demo_expires_at, deleted_at | email único (parcial: não deletado)           |
| `workspaces`   | name, currency (BRL), owner_user_id                                                                                                                               | —                                             |
| `memberships`  | workspace_id, user_id, role (`owner`)                                                                                                                             | único (workspace, user)                       |
| `sessions`     | user_id, refresh_token_hash, family_id, persistent, user_agent, ip_hash, expires_at, revoked_at, last_used_at                                                     | índice (user_id), (refresh_token_hash)        |
| `user_tokens`  | user_id, purpose (`verify_email`/`reset_password`/`change_email`), token_hash, expires_at, used_at                                                                | token_hash único                              |
| `audit_events` | workspace_id, actor_user_id, entity_type, entity_id, action, changes (jsonb, sem segredos), created_at                                                            | índice (workspace_id, entity_type, entity_id) |

### 9.2 Núcleo financeiro

| Tabela                     | Campos principais                                                                                                                                                                                  | Restrições                                                                                                                                        |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `accounts`                 | workspace_id, name, type (`checking/savings/wallet/payment/investment/other`), institution, initial_balance_cents, initial_balance_date, color, icon, description, archived_at                     | nome único por workspace (ativo); exclusão bloqueada se houver entradas (FK RESTRICT + regra)                                                     |
| `account_entries` (ledger) | workspace_id, account_id, amount_cents (±), entry_date, kind (`settlement/transfer_out/transfer_in/adjustment/invoice_payment/reversal`), source_type, source_id, reverses_entry_id                | imutável; índice (workspace_id, account_id, entry_date)                                                                                           |
| `adjustments`              | workspace_id, account_id, amount_cents, date, reason                                                                                                                                               | reason obrigatório                                                                                                                                |
| `categories`               | workspace_id, parent_id (null = superior), type (`income/expense`), name, color, icon, description, is_system ("Outros"), archived_at                                                              | CHECK de 1 nível (trigger/regra); único (workspace, type, parent_id, lower(name)) — RF026                                                         |
| `transactions`             | workspace_id, type (`income/expense`), description, amount_cents (>0), category_id, account_id, date (competência), due_date, status (`pending/paid/received/canceled`), notes, fee_of_transfer_id | CHECK status×type; índices (workspace, date), (workspace, due_date, status), (workspace, category_id), trigram em description/notes para pesquisa |
| `settlements`              | workspace_id, transaction_id, amount_cents, settled_on, account_entry_id, reversed_at                                                                                                              | Σ ≤ amount (garantido em transação com FOR UPDATE)                                                                                                |
| `transfers`                | workspace_id, from_account_id, to_account_id, amount_cents, date, description, notes, status (`scheduled/completed/reversed`)                                                                      | CHECK from ≠ to                                                                                                                                   |

### 9.3 Crédito

| Tabela               | Campos principais                                                                                                                                                               | Restrições                                                    |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| `credit_cards`       | workspace_id, name, institution, brand, limit_cents, closing_day, due_day, default_account_id (opcional), color, icon, description, last4 (opcional, só 4 dígitos), archived_at | CHECK dias 1–31; **nunca** número completo/CVV                |
| `card_cycle_changes` | card_id, closing_day, due_day, effective_from                                                                                                                                   | RN023                                                         |
| `invoices`           | workspace_id, card_id, reference_month (date, dia 1), closing_date, due_date                                                                                                    | **único (card_id, reference_month)**                          |
| `purchases`          | workspace_id, card_id, category_id, description, total_cents, purchase_date, installments_count, notes, status (`active/canceled`)                                              | CHECK count ≥ 1                                               |
| `invoice_items`      | workspace_id, invoice_id, kind (`installment/charge/credit`), purchase_id, installment_number, amount_cents, category_id, description, reverses_item_id                         | único (purchase_id, installment_number) para kind=installment |
| `invoice_payments`   | workspace_id, invoice_id, account_id, amount_cents, paid_on, account_entry_id, reversed_at                                                                                      | —                                                             |

Total da fatura, pago, restante, status e limite disponível são **derivados por consulta** (não armazenados).

### 9.4 Planejamento

| Tabela    | Campos principais                                                                                                  | Restrições                                                                                |
| --------- | ------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| `budgets` | workspace_id, category_id, kind (`expense_limit/income_goal`), month (date, dia 1), amount_cents (>0), description | **único (workspace, category, month, kind)**; CHECK kind compatível com tipo da categoria |

**Categorias padrão propostas** (Q-10):

- _Despesa_: Moradia (Aluguel, Condomínio, Energia, Água, Internet), Alimentação (Supermercado, Restaurantes, Delivery, Padaria), Transporte (Combustível, Transporte público, Aplicativos, Manutenção), Saúde (Plano de saúde, Farmácia, Consultas), Educação, Lazer, Compras, Assinaturas, Tarifas bancárias, Juros e encargos, Impostos, Outros.
- _Receita_: Salário, Trabalho autônomo, Vendas, Serviços, Rendimentos, Reembolsos, Outros.

### 9.5 Demo

Usuário `is_demo = true` + workspace próprio, populado por um _seeder_ de domínio que **usa os mesmos services** do sistema (garante que os dados são coerentes com as regras). Job horário (`@nestjs/schedule`) apaga workspaces de demo expirados em cascata.

### 9.6 Exclusão e arquivamento

- Contas, categorias e cartões: **arquivar** por padrão; excluir só sem histórico (RF016, RF024, RF070).
- Lançamentos: excluir só pendentes sem liquidação (RF034); demais → cancelar/estornar.
- Usuário: exclusão real de dados pessoais e do workspace (LGPD), conforme Q-9.

---

## 10. Dependências entre módulos

```
config/common/database
        │
     auth ── users ── workspaces ── sessions ── mail ── storage
        │
   ┌────┴─────────────┐
accounts ── ledger   categories
   │         │          │
   ├── transactions (settlements) ┘
   ├── transfers (+ tarifa → transactions)
   └── credit-cards ── invoices ── installments/purchases
                                 │
             budgets (limites e metas de receita) ← facts view
                                 │
                             dashboard
                                 │
                               demo (usa todos os services)
audit ← consumido por todos os módulos financeiros
```

Ordem de construção = ordem das etapas 4 → 8. `budgets` e `dashboard` dependem da visão de fatos, que depende de transações **e** cartões; por isso o planejamento financeiro vem depois da Etapa 6.

---

## 11. Estratégia de autenticação e segurança

**Autenticação**

- Senha: Argon2id (parâmetros mínimos OWASP: m = 19 MiB, t = 2, p = 1, ajustados por benchmark); mínimo 8 caracteres, máximo 128, sem regras de composição forçada (NIST 800-63B).
- **Access token** JWT (HS256, 15 min) só em memória no frontend; enviado em `Authorization`.
- **Refresh token** opaco (256 bits aleatórios), guardado **com hash** em `sessions`, cookie `HttpOnly; Secure; SameSite=Strict; Path=/api/v1/auth`.
  - "Manter conectado" marcado → cookie persistente 30 dias; desmarcado → cookie de sessão + validade de 12 h no servidor.
  - **Rotação a cada uso**; reutilização de token antigo → revoga toda a família (detecção de roubo).
  - Logout revoga a sessão; tela "Sessões ativas" permite revogar outras; troca de senha revoga todas as outras sessões.
- E-mail: tokens únicos, com hash, uso único, 24 h (confirmação) e 30 min (recuperação) — RN029. Respostas de "esqueci minha senha" não revelam se o e-mail existe.

**Autorização e isolamento**

- `workspace_id` vem **exclusivamente** do token validado; nunca do corpo/URL.
- Todo repositório recebe o contexto do workspace; recurso de outro workspace responde **404** (não 403, para não confirmar existência).
- Teste automatizado de IDOR para **cada** endpoint (CT003).

**Proteções**

- `helmet` (CSP estrita no web, HSTS em produção), CORS com allowlist, rate limit global + estrito em login/cadastro/recuperação/demo, limite de tamanho de corpo.
- CSRF: endpoints com cookie (`/auth/refresh`, `/auth/logout`) exigem `SameSite=Strict` + verificação de `Origin` + cabeçalho customizado; demais endpoints usam Bearer (imunes a CSRF).
- XSS: React escapa por padrão; proibido `dangerouslySetInnerHTML`; CSP.
- SQL injection: apenas QueryBuilder/parâmetros; nunca concatenação.
- Erros: filtro global → formato padrão `{ error: { code, message, details } }`, sem stack em produção.
- Logs: pino com redação de `password`, `token`, `authorization`, `cookie`, valores monetários de payloads; IDs em vez de e-mails.
- Segredos só em variáveis de ambiente validadas na inicialização (Zod); `.env` fora do git.
- LGPD: consentimento explícito no cadastro, política de privacidade, exclusão de conta, minimização (telefone só para suporte — RN030), demo sem dados reais.
- Dependências: `pnpm audit` no CI.

---

## 12. Proposta de identidade visual

Paleta do prompt, com **ajustes de contraste verificados** (WCAG 2.2 AA exige 4,5:1 para texto normal e 3:1 para texto grande/componentes):

| Token                       | Valor   | Contraste sobre #FFFFFF                 | Uso                                                      |
| --------------------------- | ------- | --------------------------------------- | -------------------------------------------------------- |
| `brand-500` Verde principal | #29977C | **3,6:1** — falha para texto normal     | Ícones, gráficos, bordas de foco, destaques grandes      |
| `brand-700` Verde escuro    | #176B57 | **6,4:1** — aprovado                    | **Botão primário** (texto branco), links, texto em verde |
| `bg`                        | #F8FAFC | —                                       | Fundo                                                    |
| `surface`                   | #FFFFFF | —                                       | Cards, modais                                            |
| `text`                      | #0F172A | 17,9:1                                  | Texto principal                                          |
| `text-muted`                | #64748B | 4,8:1 (≈4,5:1 sobre #F8FAFC, no limite) | Texto secundário — nunca abaixo de 14 px                 |
| `success`                   | #16A34A | 3,3:1 — falha para texto                | Barras/ícones; texto de sucesso usa #15803D (≈5:1)       |
| `warning`                   | #F59E0B | 2,1:1 — falha para texto                | Barras/ícones; texto usa #B45309 (≈5:1)                  |
| `danger`                    | #DC2626 | 4,8:1 — aprovado                        | Erros, valores excedidos                                 |

Conclusão: o verde #29977C continua sendo a cor da marca, mas **botões e textos usam #176B57** para cumprir AA. Os valores de contraste serão confirmados por ferramenta na Etapa 3.

**Modo escuro** (proposta): fundo #0B1220, superfície #111A2E, borda #1E293B, texto #E2E8F0, secundário #94A3B8, marca clareada #3CC3A0 para garantir contraste sobre fundo escuro.

**Receitas × despesas**: não depender só de cor (daltonismo) — sinal (+/−), ícone de seta e rótulo sempre presentes.

**Tipografia**: Inter Variable (local), números com `tabular-nums` para alinhar valores; escala 12/14/16/18/20/24/30/36; corpo 16 px no mobile para evitar zoom em inputs.

**Marca**: logotipo simples — estrela de quatro pontas (Polaris) integrada a uma seta ascendente sutil; proposta em SVG na Etapa 3, sujeita à sua aprovação.

---

## 13. Proposta de design system

- **Tokens centralizados** em CSS variables (Tailwind v4 `@theme`): cores semânticas (`bg`, `surface`, `border`, `text`, `muted`, `brand`, `success`, `warning`, `danger`, `income`, `expense`), espaçamento em base 4 px, raios (6/10/14/9999), sombras (2 níveis discretos), durações (120/200/300 ms) e `prefers-reduced-motion`.
- **Primitivos** (shadcn/ui customizados): Button, IconButton, Input, MoneyInput (máscara BRL, teclado numérico, valor em centavos), DateInput, Select, Combobox (categoria com busca), Switch, Checkbox, RadioGroup/SegmentedControl, Tabs, Dialog, Sheet (painel lateral / bottom sheet no mobile), AlertDialog (ações destrutivas), Tooltip, Popover, Toast, Badge, Avatar, Skeleton, Progress.
- **Compostos**: KpiCard, MoneyValue (formata, colore, sinal), StatusBadge (pendente/pago/atrasado/…), ProgressBudget (barra com 80/100% e excedido), CategoryIcon, PeriodPicker (mês + navegação ‹ ›), FilterBar, DataTable (desktop) ↔ CardList (mobile), EmptyState (ilustração leve + ação), ErrorState, PageHeader, QuickAddButton.
- **Gráficos** (Recharts): rosca de categorias, barras receitas×despesas, linha de saldo/projeção (linha pontilhada para previsto), sparkline em KPIs; paleta categórica de 8 cores validada para contraste e daltonismo; tooltip acessível + tabela alternativa.
- **Padrões de formulário**: rótulos sempre visíveis, erro abaixo do campo em linguagem simples, opções avançadas recolhidas ("Mais opções"), salvar com Enter, foco no primeiro campo.
- Documentação em `docs/DESIGN_SYSTEM.md` e uma página interna `/design` (só em desenvolvimento) para inspeção visual dos componentes.

---

## 14. Estratégia de experiência do usuário

**Navegação**

- Desktop: sidebar recolhível — Início · Movimentações · Contas · Cartões · Gastos por categoria · Planejamento · Configurações. Cabeçalho mínimo: seletor de período, busca, notificações, perfil.
- Mobile: barra inferior — Início · Movimentações · **[+]** · Planejamento · Mais. O botão central fica no alcance do polegar.

**Lançamento rápido (o fluxo mais importante)**

- Botão "Novo" sempre visível + atalho `N`. Abre Sheet com seletor Despesa · Receita · Transferência · Cartão.
- **Valor primeiro** (teclado numérico), depois descrição com autocompletar a partir do histórico, que sugere a última categoria e conta usadas para aquela descrição.
- Padrões inteligentes: data = hoje; conta = última usada; status = "pago/recebido" se data ≤ hoje, "pendente" se futura; parcelas = 1.
- Campos opcionais (vencimento distinto, observações, tarifa) em "Mais opções".
- Meta: registrar uma despesa comum em **≤ 3 interações + digitação**.

**Leitura financeira**

- Dashboard em camadas: (1) quanto tenho / recebi / gastei / resultado do mês; (2) a pagar, a receber, faturas abertas, próximos vencimentos; (3) gastos por categoria + orçamentos; (4) evolução e previsão.
- "Realizado" e "Previsto" sempre lado a lado e visualmente distintos (cor sólida × hachurado/pontilhado).
- Tooltips de linguagem simples ("Comprometido: despesas pendentes deste mês que ainda vão sair").
- Todo número clicável leva aos lançamentos que o compõem (RF060).

**Estados**: skeletons do formato real; vazio com orientação e ação ("Você ainda não tem contas. Criar primeira conta"); erro com o que fazer; confirmação para destruir; toast com "Desfazer" quando reversível.

**Onboarding**: após o cadastro, um checklist curto (criar conta → registrar primeiro lançamento → definir um limite), dispensável.

**Acessibilidade**: navegação completa por teclado, foco visível, `aria-live` para toasts e alertas, alvos ≥ 44×44 px no mobile, `prefers-reduced-motion`, gráficos com alternativa textual.

---

## 15. Roadmap de desenvolvimento

| Etapa | Entrega                                                                                                           | Versão do doc             |
| ----- | ----------------------------------------------------------------------------------------------------------------- | ------------------------- |
| 1     | Análise e planejamento (este documento)                                                                           | —                         |
| 2     | Fundação: monorepo, web, api, Postgres, TypeORM, Docker, env, lint, testes, CI, docs iniciais, git                | V0.1                      |
| 3     | Design system, tokens, layouts, sidebar, header, nav mobile, temas, padrões de form/tabela/gráfico                | V0.1                      |
| 4     | Auth e usuários: cadastro, login, logout, sessões, confirmação, recuperação, perfil, exclusão, isolamento         | V0.1                      |
| 5     | Núcleo financeiro: contas, ledger, ajustes, categorias, receitas/despesas, liquidações, transferências, histórico | V0.2                      |
| 6     | Cartões, compras, faturas, parcelamentos, pagamentos, encargos, estornos, antecipação                             | V0.3                      |
| 7     | Planejamento: gastos por categoria/subcategoria, limites, metas de receita, alertas, comparações                  | V1.0                      |
| 8     | Dashboard completo, previsão, vencimentos, ambiente demonstrativo                                                 | V1.0                      |
| 9     | Qualidade e publicação: revisões de segurança/a11y/desempenho/usabilidade, CI/CD, deploy (com sua autorização)    | V1.0 — MVP aceito pelo PO |
| 10    | Pós-MVP: recorrências → metas de reserva → relatórios/exportação → 2FA                                            | V1.1+                     |

Cada etapa termina com o relatório de progresso exigido (12 itens) e atualização de `docs/PROGRESS.md`.

---

## 16. Backlog por prioridade

**P0 — bloqueia tudo**

- B-01 Monorepo, tooling, Docker, CI (Etapa 2)
- B-02 Utilitários de dinheiro (centavos, formatação BRL, divisão de parcelas) com testes de propriedade (RNF004, RN007, RN025)
- B-03 Utilitários de datas/ciclos (RN022, RN023) com testes
- B-04 Auth + sessões + isolamento por workspace (RF001, RF129, RNF002)

**P1 — núcleo do MVP**

- B-05 Perfil, confirmação de e-mail, recuperação, exclusão de conta (RF002, RF130)
- B-06 Contas, ledger, ajustes, extrato (RF003, RF012–RF019)
- B-07 Categorias + subcategorias + padrões (RF004, RF020–RF027)
- B-08 Receitas/despesas + liquidações parciais + cancelamento/estorno + busca/filtros (RF005, RF028–RF038)
- B-09 Transferências + tarifa + agendamento + estorno (RF006, RF039–RF049)
- B-10 Cartões + compras + faturas + pagamentos (RF063–RF082)
- B-11 Parcelamentos + edição/cancelamento/antecipação (RF083–RF093)
- B-12 Visão de fatos + gastos por categoria/subcategoria (RF133, US014)
- B-13 Limites de despesa e metas de receita + alertas (RF104–RF111, RF134)
- B-14 Dashboard + previsão (RF050–RF061, RF135)
- B-15 Ambiente demonstrativo (RF131, RN031)

**P2 — completam a experiência do MVP**

- B-16 Lançamento rápido com autocompletar e padrões inteligentes
- B-17 Notificações in-app derivadas
- B-18 Histórico de auditoria visível
- B-19 Onboarding em checklist
- B-20 Revisões finais (segurança, a11y, desempenho p95, usabilidade) e publicação

**P3 — pós-MVP**: recorrências, metas de reserva, relatórios/exportação, 2FA, personalização do dashboard.

Cada item vira histórias com critérios de aceitação herdados de US/CT do documento e registrados em `docs/REQUIREMENTS.md` (matriz RF → item → teste).

---

## 17. Estratégia de testes

| Nível                            | Ferramenta                                                                                  | Foco                                                                                                                                                                                                                   |
| -------------------------------- | ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unitário (domínio)               | Jest (api), Vitest (shared/web)                                                             | dinheiro, divisão de parcelas (soma exata para 1–48 parcelas e valores aleatórios), ciclo/fechamento/datas inexistentes, status derivados, consolidação de categoria, cálculo de orçamento e meta, projeção            |
| Integração (API + Postgres real) | Jest + Supertest, banco `postgres-test` dedicado, migrations aplicadas, limpeza por arquivo | todos os CT001–CT019 do doc, transações atômicas com falha injetada (CT002), concorrência (liquidações simultâneas não ultrapassam o valor), IDOR em todos os endpoints (CT003), autenticação/rotação/reuso de refresh |
| Componentes                      | Vitest + Testing Library                                                                    | MoneyInput, formulários, estados de carregamento/vazio/erro                                                                                                                                                            |
| E2E                              | Playwright                                                                                  | jornadas: cadastro→primeiro lançamento; despesa parcial; transferência; compra parcelada→fatura→pagamento; limite 80/100%; demo; em 360 px, 768 px e 1280 px                                                           |
| Acessibilidade                   | `@axe-core/playwright`                                                                      | zero violações sérias/críticas nas telas principais; navegação por teclado                                                                                                                                             |
| Desempenho                       | script de carga (autocannon) sobre base semeada                                             | p95 ≤ 500 ms em CRUD (RNF006)                                                                                                                                                                                          |
| Segurança                        | testes automatizados + `pnpm audit` + revisão manual na Etapa 9                             | cabeçalhos, rate limit, CORS, cookies, mensagens de erro                                                                                                                                                               |

Regras: nenhum teste é dado como aprovado sem execução; testes falhando nunca são ignorados; pendências registradas em `docs/TESTING.md` com motivo. CI executa lint → typecheck → unitários → integração → build (E2E no CI a partir da Etapa 4).

---

## 18. Critérios de conclusão por etapa

| Etapa | Concluída quando                                                                                                                                                                                                                                            |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | Planejamento aprovado por você e perguntas Q-1…Q-12 respondidas                                                                                                                                                                                             |
| 2     | `pnpm install`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` verdes localmente e no CI; `docker compose up` sobe Postgres + Mailpit; API responde `/api/v1/health`, Swagger em `/api/docs`; migration inicial aplica e reverte; 13 docs criados |
| 3     | Todos os componentes do §13 implementados com estados; temas claro/escuro; layouts desktop/mobile sem rolagem horizontal em 360 px; axe sem violações sérias na página de componentes                                                                       |
| 4     | Fluxos de auth ponta a ponta (UI + API + banco) com testes de integração e E2E; IDOR e reuso de refresh testados; e-mails chegam no Mailpit                                                                                                                 |
| 5     | CT001, CT002, CT005–CT008 passando; saldo = saldo inicial + entradas do ledger em todos os cenários; telas completas com filtros/paginação/estados                                                                                                          |
| 6     | CT010–CT012 passando; ciclo/fechamento/datas inexistentes cobertos; pagamento parcial e estorno sem dupla contagem; limite disponível correto                                                                                                               |
| 7     | CT014, CT017–CT019 passando; consolidação sem duplicidade incluindo cartão; alertas 80/100% sem bloqueio                                                                                                                                                    |
| 8     | CT009 passando; dashboard 100% de dados reais; previsão sem duplicar fatura × parcelas; demo criada em < 3 s, isolada, expirada e limpa automaticamente (testado)                                                                                           |
| 9     | Todos os testes verdes; p95 medido e registrado; revisões de segurança e a11y documentadas; CI/CD configurado; publicação somente com sua autorização                                                                                                       |

Em todas: critérios do §22 do prompt (integração front/back, persistência, validação, erros, autorização, responsividade, estados, feedback, testes executados, documentação, sem erros de tipagem/build).

---

## Perguntas para decisão do PO

| #    | Pergunta                                                                                                                                                                                                                                 | Minha recomendação                                                                                                                                                         |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Q-1  | Confirma **RN015–RN034** (marcadas como "propostas" no doc) como regras vigentes?                                                                                                                                                        | Sim                                                                                                                                                                        |
| Q-2  | Em lançamentos comuns (fora do cartão), o "realizado" do mês usa a **data em que foi pago/recebido** (regime de caixa) ou a **data do lançamento** (competência)?                                                                        | Data do pagamento/recebimento para realizado; data de vencimento para pendentes. Coerente com RN021, RN033 e com o saldo.                                                  |
| Q-3  | O que é **"estornar"** uma despesa/receita já paga? (a) desfazer a liquidação — volta o saldo e o lançamento fica _cancelado_ com histórico; ou (b) também permitir "estorno parcial" (ex.: reembolso de R$ 30 de uma compra de R$ 100). | (a) no MVP, com estorno por liquidação (cada pagamento parcial pode ser estornado individualmente). Reembolsos parciais → lançamento de receita na categoria "Reembolsos". |
| Q-4  | Incluir **RF022** (personalização completa de categorias) no MVP?                                                                                                                                                                        | Sim — sem ela as subcategorias não funcionam.                                                                                                                              |
| Q-5  | Limites/metas podem ser definidos **também em subcategorias**?                                                                                                                                                                           | Sim, opcionalmente; a superior continua agregando tudo (RN027).                                                                                                            |
| Q-6  | Qual **provedor de e-mail** em produção, e quem não confirmou o e-mail perde algo?                                                                                                                                                       | Provedor decidido na Etapa 9 (ex.: Resend ou SMTP); nenhuma restrição funcional, apenas aviso persistente e reenvio.                                                       |
| Q-7  | O **telefone** pode ser editado no perfil? É validado (formato BR)?                                                                                                                                                                      | Editável; validação de formato BR (+55, DDD, 10–11 dígitos), sem verificação por SMS.                                                                                      |
| Q-8  | Pagamento de fatura **acima do restante**: bloquear ou gerar crédito na próxima fatura?                                                                                                                                                  | Bloquear no MVP (mais simples e sem ambiguidade).                                                                                                                          |
| Q-9  | **Exclusão de conta**: imediata e definitiva, ou com carência (ex.: 7 dias para desistir)?                                                                                                                                               | Imediata, após confirmação com senha; dados apagados em cascata; só um registro anônimo mínimo de auditoria.                                                               |
| Q-10 | Aprova a **lista de categorias padrão** do §9.4?                                                                                                                                                                                         | —                                                                                                                                                                          |
| Q-11 | Aprova a substituição **Express → NestJS** e Zod compartilhado (D-1, D-2)?                                                                                                                                                               | Sim                                                                                                                                                                        |
| Q-12 | Aprova o **módulo Configurações** mínimo e as **notificações in-app derivadas** (sem e-mail) no MVP?                                                                                                                                     | Sim                                                                                                                                                                        |
