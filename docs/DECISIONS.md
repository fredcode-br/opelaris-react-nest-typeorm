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

## ADR-021 — Sessões: access token em memória + refresh opaco rotativo em cookie

Access token JWT HS256 de 15 min (`sub`, `wid`, `sid`), guardado só em memória no navegador (nunca em `localStorage`). Refresh token opaco de 256 bits, salvo no banco apenas como SHA-256, em cookie `HttpOnly; SameSite=Strict; Path=/api/v1/auth` (`Secure` em produção). Cada uso gira o token; cada `family_id` é um dispositivo. Reuso de token já girado revoga a família inteira (roubo provável), exceto numa janela de 15 s, que só recusa (abas/requisições simultâneas). "Manter conectado": cookie persistente de 30 dias renovado a cada uso; sem ele, cookie de sessão do navegador e validade absoluta de 12 h. O guard global confere no banco se a sessão segue ativa, para logout, troca de senha e exclusão valerem na hora. No navegador, uma renovação por vez (Web Locks + promessa única) e logout propagado entre abas (BroadcastChannel).

## ADR-022 — CSRF nos endpoints com cookie

`/auth/refresh` e `/auth/logout` exigem o cabeçalho `X-Opelaris-Client: web` (força preflight CORS) e, quando há `Origin`, que ela esteja em `CORS_ORIGINS`/`APP_URL`, além do `SameSite=Strict`. Os demais endpoints usam Bearer e não são suscetíveis a CSRF.

## ADR-023 — Argon2id via `@node-rs/argon2`

Binário pré-compilado (sem etapa de compilação nem script de instalação), parâmetros OWASP (m = 19 MiB, t = 2, p = 1; ~17 ms por hash nesta máquina). Login com e-mail inexistente verifica um hash fictício para igualar o tempo de resposta (não revela contas).

## ADR-024 — E-mails: transportes `file`, `smtp` e `memory`

Desenvolvimento grava `.eml` em `.data/outbox` (sem Docker/Mailpit na máquina do PO); produção exige `smtp` (provedor definido na Etapa 9, Q-6); testes usam memória. Links levam o token no fragmento (`#token=`), que não vai a servidores nem ao cabeçalho Referer, e o app o remove da barra de endereço ao ler. Tokens de uso único, salvos como hash; confirmação e troca de e-mail valem 24 h, recuperação 30 min (RN029); um novo pedido invalida o anterior.

## ADR-025 — Troca de e-mail confirmada no novo endereço

O e-mail só muda depois do clique no link enviado ao novo endereço; o endereço atual recebe um aviso do pedido. Evita perder a conta por erro de digitação e tomada de conta com sessão aberta. Exige a senha atual.

## ADR-026 — Exclusão imediata e definitiva da conta (Q-9)

Requer senha atual e digitar "EXCLUIR". Apaga usuário, workspace (em cascata, inclusive dados financeiros futuros), sessões, tokens e a foto; resta só um registro anônimo `account_deleted` em `audit_events` (sem usuário, workspace ou e-mail). Sem `deleted_at` — não há período de retenção aprovado.

## ADR-027 — Foto de perfil reprocessada no servidor

Upload de até 5 MB (JPG, PNG, WebP) é decodificado e convertido pelo `sharp` em WebP 256×256 (remove metadados como EXIF/GPS e descarta arquivos que não são imagem). Armazenamento local em `STORAGE_DIR` por trás de `StorageService` (troca por armazenamento de objetos na Etapa 9). A foto é servida só ao próprio usuário por `GET /users/me/avatar` autenticado.

## ADR-028 — Limites de requisição configuráveis

Limite global por IP (`RATE_LIMIT`, padrão 120/min) e limite estrito nas rotas de login, cadastro, recuperação e reenvio (`AUTH_RATE_LIMIT`, padrão 10/min). Os E2E sobem uma API própria (porta 3100, banco `_test`) com limites altos, pois cada teste cria uma conta; os limites reais têm teste de integração.

## ADR-029 — Confirmação de e-mail não bloqueante

Conforme o plano aprovado: a conta funciona sem confirmar; um aviso com "Reenviar link" fica no topo até a confirmação. Redefinir a senha pelo e-mail também confirma o endereço (comprova a posse).

## ADR-030 — Termos e política de privacidade em versão preliminar

Textos redigidos a partir do comportamento real do sistema (dados coletados, finalidade, cookie essencial, exclusão), marcados na própria página como "versão preliminar, sujeita a revisão jurídica" (L-16). O cadastro grava `terms_accepted_at` e `privacy_policy_version = 2026-12-14`.

## ADR-031 — Ledger imutável com estorno compensatório na mesma data

`account_entries` só recebe INSERT (trigger bloqueia UPDATE; DELETE fica só para a cascata da exclusão de conta — LGPD). Pagamentos, transferências e ajustes geram entradas; estornos e recálculos (Q-13, Q-15) geram entradas opostas com `reverses_entry_id` e a **mesma data** da original, desfazendo o efeito sem reescrever o passado. Saldo = saldo inicial + Σ entradas; o extrato oculta pares estornados e calcula o saldo corrente com função de janela.

## ADR-032 — Integridade por FKs compostas (id, workspace_id)

Toda referência financeira (conta, categoria, lançamento, transferência, pagamento, ajuste) usa FK composta com `workspace_id`: mesmo um erro na aplicação não consegue ligar dados de ambientes diferentes. Ids alheios em qualquer endpoint respondem 404 (RNF002), coberto por teste de integração em todos os endpoints financeiros.

## ADR-033 — Transferência: data define efetivada × agendada; tarifa vinculada

Data até hoje → efetivada (débito e crédito na mesma transação — RF043). Data futura → agendada, sem efeito no saldo, efetivada manualmente com a data real (RF042). A tarifa é uma despesa separada (RF045) com `transfer_id`, na conta de origem, categoria escolhida ou "Tarifas bancárias" (se removida, "Outros"); é paga, alterada e estornada junto com a transferência (RN019) e não pode ser mexida pela tela de lançamentos.

## ADR-034 — Contas arquivadas e exclusão

Arquivada não recebe novos lançamentos nem transferências (RN015), mas pagamentos de pendentes já existentes continuam possíveis e o saldo continua no total (RF017). Exclusão só sem nenhuma movimentação, inclusive pendentes (RF016). Nome único entre contas ativas.

## ADR-035 — Saldo inicial imutável; correção por ajuste

O saldo inicial e a data não mudam depois do cadastro (RF015). A tela pede o **saldo correto** e registra a diferença como ajuste com motivo e data (até hoje, não anterior ao saldo inicial), visível no extrato e no histórico da conta.

## ADR-036 — Regras de categorias

Um nível de subcategorias, mesmo tipo da principal (trigger no banco). "Outros" (um por tipo) é de sistema: só cor, ícone e descrição mudam; aceita subcategorias desde a Q-40. Arquivar a principal arquiva as subcategorias; reativar uma subcategoria exige a principal ativa. Excluir com lançamentos exige reclassificar para outra categoria ativa do mesmo tipo (RF024); com subcategorias, a exclusão é bloqueada. O tipo só muda sem lançamentos e sem subcategorias. Categorias padrão (Q-10) vêm de uma função SQL usada no cadastro e na migration (para ambientes existentes).

## ADR-037 — Exclusão × cancelamento de lançamentos

Excluir só vale para pendente que **nunca** teve pagamento (RF034); com qualquer pagamento (mesmo estornado), o caminho é cancelar, que estorna todos os pagamentos e mantém o histórico (Q-13). O registro de auditoria da exclusão é mantido.

## ADR-038 — Concorrência: trava pessimista + versão

Pagar, estornar, cancelar e editar travam a linha (`SELECT … FOR UPDATE`) antes de calcular o restante. Edições enviam `version`; divergência responde 409 `VERSION_CONFLICT` ("alterado em outra tela"). Teste de integração dispara pagamentos simultâneos do mesmo restante: só um passa.

## ADR-039 — Histórico visível a partir de `audit_events`

Cada alteração financeira registra ação e campos alterados (sem dados sensíveis) em `audit_events`; `GET /{accounts|categories|transactions|transfers}/:id/history` devolve resumos prontos em pt-BR. `created_at` de `audit_events` e do ledger passou a `clock_timestamp()` para ordenar eventos da mesma transação (ex.: "Criado" antes de "Pagamento").

## ADR-040 — Datas financeiras como texto `AAAA-MM-DD`

O driver `pg` devolve colunas `date` como texto, sem conversão de fuso (evita o dia "voltar" ao converter para `Date`). "Hoje" é sempre calculado em America/Sao_Paulo (`todayInTimezone`), na API e na web.

## ADR-041 — Telas financeiras: painéis laterais e lançamento rápido

Formulários e detalhes abrem em painel lateral (de baixo para cima no celular) a partir de qualquer tela, por um provedor único carregado sob demanda; o lançamento rápido do cabeçalho e do "+" passa a abrir receita, despesa e transferência (compra no cartão segue "Em breve" até a Etapa 6). Duplicar abre o formulário de novo lançamento pré-preenchido (RF035, RF049). A nova área "Categorias" entrou no menu (grupo "Mais" no celular).

## ADR-042 — Filtros e pesquisa

Lista de receitas e despesas filtra por mês, tipo, situação (inclui "Atrasadas", calculada: pendente com vencimento antes de hoje — RF038), conta, categoria (a principal inclui as subcategorias), faixa de valores e texto (descrição e observações, `ILIKE` com curingas escapados e índice trigrama); ordenação e paginação no servidor. Filtro de categoria aparece quando o tipo é escolhido, porque categorias são de um tipo só.

## ADR-043 — Ciclo do cartão em segmentos e remarcação ordinal das faturas (Q-16)

O ciclo (dia de fechamento e de vencimento) fica em `card_cycles`, uma linha por segmento com `applies_after` (o primeiro tem `NULL`). Uma fatura fecha no dia de fechamento de cada mês, limitado ao último dia do mês. A compra feita no dia do fechamento vai para a fatura seguinte (RN022). O vencimento é a primeira data com o dia de vencimento estritamente depois do fechamento. O cálculo é puro e fica em `@opelaris/shared` (`card-cycle.ts`), usado pela API e pela prévia da tela.

Quando os dias mudam, a API exige `cycleChange`, que o usuário escolhe a cada vez (decisão do PO, Q-16):

- `current`: o novo segmento vale a partir de hoje;
- `next`: o novo segmento vale a partir do fechamento da fatura atual.

As faturas que fecham depois do novo segmento recebem as datas da mesma posição na nova sequência. Faturas que caem nas mesmas datas são unidas. As parcelas não antecipadas são redistribuídas pelo novo calendário e as faturas vazias são removidas. Faturas fechadas nunca mudam.

Desvio do plano §9.3: a tabela se chama `card_cycles` (e não `card_cycle_changes`) e guarda também o segmento inicial.

## ADR-044 — Faturas criadas sob demanda, identificadas pela data de fechamento

A fatura é gravada quando recebe o primeiro item (upsert por cartão + data de fechamento). A fatura atual sem itens aparece na API com `id: null`.

Desvio do plano §9.3: a chave única é `(card_id, closing_date)`, `DEFERRABLE INITIALLY DEFERRED`, em vez de `(card_id, reference_month)`. Motivo: com a mudança de ciclo (Q-16), duas faturas podem trocar de data dentro da mesma transação e o "mês de referência" deixa de ser estável. A referência exibida ("jan/2027") vem do mês de vencimento.

## ADR-045 — Máximo de 48 parcelas

O documento não define um teto. Adotamos 48 (`MAX_INSTALLMENTS`) para evitar erros de digitação (ex.: 120 em vez de 12) e manter a fatura e o limite legíveis. Decisão técnica de baixo impacto; o PO pode ajustar.

## ADR-046 — Totais, crédito transportado, situação e trava da fatura são calculados

Nada disso é armazenado:

- **Total** = itens (parcelas + encargos − créditos) + crédito vindo da fatura anterior.
- **Crédito transportado:** um saldo credor (negativo) passa para a fatura seguinte; um saldo devedor não passa (RN024).
- **Situação:**
  - "Paga" quando houve pagamento e o restante é zero;
  - "Parcialmente paga" quando houve pagamento e ainda falta;
  - "Aberta" enquanto o fechamento é depois de hoje;
  - depois do fechamento, "Paga" se o total é ≤ 0, senão "Fechada".
- **"Vencida":** condição calculada (L-15) — fechada, com restante e vencimento antes de hoje.
- **Fatura travada:** fechada ou com pagamento. Itens de fatura travada só mudam por crédito (Q-17).
- **Limite usado** = max(0, Σ itens − Σ pagamentos ativos) (RF066, RF087).

## ADR-047 — Destino dos créditos de estorno e cancelamento (L-4)

Um estorno parcial, ou o cancelamento de uma compra já faturada, gera um crédito vinculado à compra. Ele vai para a primeira fatura com fechamento depois de hoje que ainda não tem pagamento. No cancelamento:

- as parcelas que estão em faturas não travadas são removidas;
- vira crédito o que já foi faturado, menos os créditos anteriores.

Desvio do plano §9.3: não há `reverses_item_id`. O crédito aponta para a compra (`purchase_id`), que é o vínculo útil no histórico (RF088).

## ADR-048 — Pagamento de fatura

- Qualquer fatura com valor em aberto pode ser paga, inclusive as futuras (ADR-073; até 01/01/2027, pagar uma futura respondia 409).
- Valor acima do restante é bloqueado (Q-8). Valem as regras de data da Q-14 e a conta precisa estar ativa.
- O pagamento gera uma entrada `invoice_payment` no ledger. Ela reduz o saldo, não é despesa (RF079) e aparece no extrato como "Pagamento da fatura {cartão}".
- O estorno do pagamento cria a entrada compensatória (ADR-031).

Desvio do plano §9.3: a ligação fica em `account_entries.invoice_payment_id` (como nos pagamentos de lançamentos da Etapa 5), e não em `invoice_payments.account_entry_id`.

## ADR-049 — Antecipação registra o que o banco fez (RF092, L-5)

"Antecipar N parcelas" move as últimas N parcelas futuras para a fatura atual e as marca como antecipadas. Parcela em fatura futura que já tem pagamento não entra na conta (ADR-073). O desconto informado vira crédito vinculado à compra na mesma fatura.

## ADR-050 — Edição de compra (Q-17), parcelas pagas fora (Q-18) e categorias

**Edição de compra (Q-17).** Com alguma parcela em fatura travada, antecipada ou com crédito, a compra fica travada: só descrição, categoria e observações podem mudar (e são repassadas aos itens). Fora isso, a edição recalcula tudo.

**Parcelas pagas fora do Opelaris (Q-18).**

- A API sugere quantas parcelas já venceram (`suggestedPaidOutside`) e o usuário confirma.
- Essas parcelas ficam no histórico da compra, mas fora das faturas, do limite e dos saldos.

**Categorias.** Reclassificar uma categoria excluída passa a mover também compras e encargos. A contagem de uso da categoria inclui compras e itens de fatura.

## ADR-051 — Compra acima do limite pede confirmação (UC004)

A API responde 422 `LIMIT_EXCEEDED` com o valor disponível. A tela mostra uma confirmação e reenvia com `confirmOverLimit: true`. O cartão passa a mostrar "Acima do limite em R$ X".

## ADR-052 — Telas de cartões

- **`/cartoes`:**
  - limite total, usado e disponível dos cartões ativos;
  - em cada cartão: barra de limite com texto, fatura atual com situação, melhor dia de compra e faturas vencidas.
- **`/cartoes/:id`:**
  - navegador de faturas (anteriores, atual e futuras — RF076);
  - painel da fatura com itens, encargos, créditos, pagamentos e histórico;
  - compras com filtros por período, categoria, valor, situação e texto (RF069).
- **Painéis laterais:** a compra (formulário com prévia das faturas e detalhe com parcelas — RF093) e a fatura também abrem em painel lateral de qualquer tela.
- **Lançamento rápido:** "Compra no cartão" foi habilitado; com um único cartão ativo, ele já vem escolhido.

Desvio do plano §9.3: o campo opcional `last4` (4 últimos dígitos) não foi criado. Ele não consta do RF063, e não guardar nenhum dígito simplifica o RF071. Pode ser incluído a pedido do PO.

## ADR-053 — Visão `finance_facts`: uma única fonte para gastos, limites e metas

Gastos por categoria, limites e metas leem a visão SQL `finance_facts`, que une três origens:

- **pagamentos (liquidações) não estornados** → realizado, na data do pagamento (Q-2);
- **saldo pendente** de receitas e despesas não canceladas → previsto, na data de vencimento;
- **itens de fatura** (parcelas, lançamentos e créditos) → realizado, na data de vencimento da fatura (RN021). Créditos entram negativos.

Consequências:

- **Pagamento de fatura** não é fato de categoria: só a parcela conta, então pagar a fatura não duplica o gasto (RN034, CT017).
- **Transferências** e lançamentos cancelados não aparecem; estornos de pagamento saem do realizado (RN033). A tarifa de transferência entra como a despesa vinculada que é.
- **Parcelas pagas fora do Opelaris** não têm fatura e ficam de fora pela própria junção (Q-20).
- **Subcategorias:** a soma de uma categoria principal inclui as subcategorias (RN027).

A visão não guarda dados. Os índices das tabelas de origem bastam para o volume de uso pessoal; se ficar lenta, vira visão materializada sem mudar a API.

## ADR-054 — Limites e metas no módulo financeiro

- **Tabela `budgets`:** uma linha por espaço, categoria, mês e tipo (I-5, RF105). O mês é guardado como o 1º dia, e a API usa `"AAAA-MM"`.
- **Tipo derivado no servidor:** categoria de despesa gera limite; de receita, meta. O cliente não escolhe.
- **Indicadores calculados a cada leitura** (Q-19):
  - **limite:** utilizado (realizado), comprometido (previsto), restante = limite − utilizado − comprometido;
  - **percentual:** parte inteira de utilizado ÷ limite. A situação é `warning` a partir de 80%, `reached` em 100% e `exceeded` acima;
  - **meta:** recebido, previsto e faltante = meta − recebido. A situação é `achieved` quando o recebido chega à meta.
- **Totais sem dupla contagem (RN027):** o limite de uma subcategoria cuja principal também tem limite no mês é marcado `coveredByParent` e fica fora dos totais.
- **Ciclo de vida da categoria:**
  - excluir a categoria apaga os limites e metas dela (`ON DELETE CASCADE`);
  - mudar o tipo de uma categoria com limite ou meta é recusado (`CATEGORY_TYPE_LOCKED`).
- **Renovação (Q-21):** "Repetir nos próximos meses" (1 a 12) e "Copiar do mês anterior" usam `ON CONFLICT DO NOTHING`, então nunca alteram um mês que já tem valor. Copiar ignora categorias arquivadas. A resposta diz quantos meses foram criados e quantos foram mantidos.
- **Histórico:** criação, alteração e exclusão ficam em `audit_events` (entidade `budget`).

## ADR-055 — Avisos de limite derivados no cliente

Os avisos não são gravados (Q-12):

- **Sino no cabeçalho:** lista os limites do mês atual em `warning`, `reached` ou `exceeded`, já calculados pela API.
- **Aviso na hora:** um observador compara as situações entre atualizações dos dados. Quando um limite sobe de faixa, mostra um aviso ("É só um aviso: nenhuma despesa é bloqueada"). No carregamento inicial ele não avisa, para não repetir avisos já vistos.

Assim nada bloqueia despesas (RF107) e não há tabela de notificações para manter. Os avisos de vencimento, incluídos na Etapa 8, seguem o mesmo princípio (ADR-059).

## ADR-056 — Tela de gastos por categoria

- **Comparação:** "Mês anterior" (padrão), "Mesmo mês do ano passado" ou "Não comparar". A variação aparece em valor e percentual.
- **Rosca:** até 7 categorias com maior valor, mais "Outras". As cores seguem a ordem do cadastro de categorias, não o ranking do mês, para a mesma categoria manter a cor. Há tabela equivalente ("Ver tabela").
- **Previsto separado:** "Ainda a pagar no mês" não entra na rosca.
- **Detalhamento:** cada categoria ou subcategoria abre um painel com os lançamentos que compõem o valor. Cada item abre o lançamento, a compra ou a fatura.
- **Percentual da barra:** `BudgetProgress` passou a mostrar o percentual calculado pela API (parte inteira). Antes arredondava, e 79,98% aparecia como "80%" ainda "dentro do limite".

## ADR-057 — Dashboard calculado na leitura, com os mesmos filtros em tudo

- **Nada é gravado:** saldo (ledger), receitas e despesas (`finance_facts`), faturas (`InvoiceBook`) e movimentações recentes são calculados a cada consulta. Como as consultas ficam sob a chave `finance` do TanStack Query, qualquer lançamento, pagamento ou compra atualiza o painel na hora.
- **Realizado e previsto** são campos separados na resposta e textos separados na tela (RF059). "Resultado" mostra o realizado, com o projetado como apoio.
- **Saldo (Q-23):** todas as contas ativas, ou a conta filtrada.
- **Filtros (RF052):** conta, cartão, categoria (principal inclui subcategorias) e situação. Conta e cartão são exclusivos entre si. Filtrar por conta exclui gastos de cartão, porque cartão não é conta; as faturas consideradas são as dos cartões que têm essa conta como padrão de pagamento.
- **A pagar, a receber e faturas abertas:** o que vence no mês escolhido mais o que já está atrasado, pelo valor que falta.
- **Detalhamento (RF060):** `GET /dashboard/facts` devolve os fatos que compõem o indicador, com os mesmos filtros; a soma bate com o número mostrado (testado). Cada item abre o lançamento, a compra ou a fatura. Filtro com recurso de outro usuário responde 404.
- **Alcance dos filtros:** previsão e vencimentos seguem só o filtro de conta; limites e metas não são filtrados (valem para todas as contas e cartões, e a tela diz isso).

## ADR-058 — Previsão de saldo (RF056, RN020)

- **Saldo previsto** = saldo de hoje + receitas pendentes − despesas pendentes − faturas com valor a pagar + transferências agendadas que cruzam o conjunto de contas.
- **Sem dupla contagem:** cartão entra só pela fatura (valor restante); as parcelas não são somadas de novo.
- **Transferências internas** se anulam. Com filtro de conta, contam como entrada ou saída dessa conta.
- **Vencidos e não pagos (Q-22)** entram hoje, com aviso de quantos e quanto.
- **Horizontes** de 30, 90, 180 e 365 dias (L-12), com saldo final e menor saldo do período. O gráfico é em degraus, porque o saldo muda em datas específicas.
- **Limite:** só considera o que já está registrado e, desde a ADR-063, as compras recorrentes no cartão ainda não lançadas. Recorrências em contas (ADR-069) contam só pelo lançamento pendente já criado.

## ADR-059 — Vencimentos e avisos derivados

- `GET /dashboard/upcoming?days` (0 a 30, padrão 7) lista atrasados e próximos vencimentos, com o valor que falta. Na tela, "Ver todos" amplia para 30 dias (Q-24).
- O sino usa a mesma consulta e avisa atrasados e vencimentos de hoje e amanhã, além dos limites. Como no ADR-055, nada é gravado: pagar a conta remove o aviso.

## ADR-060 — Ambiente demonstrativo (RF131, RN031, Q-25)

- **Conta temporária comum**, marcada com `users.is_demo` e `demo_expires_at` (24 h). Isolamento, autorização e exclusão em cascata são os mesmos de qualquer conta; não existe caminho de acesso especial.
- **Dados fictícios criados pelos mesmos serviços** do sistema (3 meses de histórico, cartão, faturas pagas, limites, uma conta atrasada), com variação determinística. Medido em 0,4 a 0,6 s (meta do plano: menos de 3 s).
- **Sem credencial:** a senha é aleatória e descartada, e a entrada por e-mail e senha recusa contas de demonstração. O e-mail usa o domínio reservado `.invalid`, então nunca recebe mensagens.
- **Restrições (Q-25):** trocar e-mail ou senha e excluir a conta respondem 403 `DEMO_RESTRICTED`. Nome e dados financeiros são editáveis.
- **Fim:** "Sair da demonstração" apaga tudo na hora. Expiradas não renovam a sessão e são apagadas pela limpeza horária e a cada nova demonstração.
- **Limpeza com `setInterval`** no próprio serviço, em vez de `@nestjs/schedule`: uma única tarefa simples não justifica mais uma dependência. Se a API passar a rodar em várias instâncias, a limpeza simultânea é inofensiva (apagar o que já foi apagado não tem efeito).
- **Rotas em `/auth/demo`** porque o cookie de sessão só é enviado a `/api/v1/auth`. Criar demonstração usa o limite de requisições mais rígido da autenticação e a proteção CSRF de renovar e sair.

## ADR-061 — Evolução mensal

- Receitas e despesas realizadas dos últimos 6 meses (a API aceita 3 a 12) e saldo das contas no fim de cada mês.
- **Saldo nulo, não zero,** antes da primeira conta e em meses futuros: um zero ali mostraria um salto falso no gráfico.

## ADR-062 — Correção do ciclo do cartão (Q-26)

- **Problema:** um cartão cadastrado com fechamento errado e corrigido depois mantinha as compras antigas no ciclo antigo (Q-16). As parcelas ficavam um mês à frente do banco.
- **Decisão:** a edição do cartão ganhou a opção "Corrigir o cadastro: sempre foi assim" (`scope: 'correction'`). Ela troca todos os ciclos do cartão por um só e recalcula tudo, inclusive faturas fechadas. É exceção à Q-16 só para erro de cadastro; mudança real de ciclo continua sem tocar em faturas fechadas.
- **Pagamentos** ficam na fatura do mesmo mês de vencimento. Se o total dela mudar, a sobra vira crédito na seguinte e a falta aparece como valor a pagar.
- **Pagas fora (Q-18):** a quantidade é ajustada pela diferença de parcelas que já tinham vencido quando a compra foi registrada.
- Quem já corrigiu os dias antes desta opção vê, na edição, "Estes dias sempre valeram: recalcular as compras antigas" (`hasPastCycles`).

## ADR-063 — Compras recorrentes no cartão (Q-27 a Q-29)

- **Escopo:** LR010 antecipado só para despesas no cartão. Contas, receitas e frequência "personalizada" ficam para a Etapa 10.
- **Cada cobrança vira uma compra à vista comum** na data dela. Fatura, limite, gastos, estorno e edição usam as regras existentes; editar uma cobrança só é editar a compra (RF099).
- **Série por âncora e índice:** a data é calculada da âncora (dia 31 → 28/02 → 31/03), sem acumular desvio. Mudar a próxima data ou a frequência começa outra série. Quinzenal = 15 dias.
- **Sem agendador:** um interceptor lança o que venceu na primeira requisição autenticada do dia de cada espaço, antes de responder. Falha não derruba a requisição e é tentada na próxima.
- **Sem duplicidade (RN012, RN026):** trava do cartão e da recorrência, mais chave única (recorrência, data da ocorrência).
- **Limite:** só é ocupado no lançamento. Ao cadastrar ou editar, passar do limite pede confirmação (UC004); o lançamento automático não é bloqueado, porque a cobrança acontece no banco de qualquer forma.
- **Início no passado:** até 366 dias. Cobrança em fatura já vencida no cadastro conta como paga fora (Q-18).
- **Pausa:** o que cairia na pausa não é lançado ao retomar. Encerrar é definitivo e preserva as compras. Arquivar o cartão pausa as recorrências dele, sem retomada automática.
- **Previsão (RF102):** as próximas cobranças entram na fatura em que cairiam. Limites e metas não as contam antes do lançamento.

## ADR-064 — E2E sobre a web compilada

O servidor de desenvolvimento do Vite entrega cerca de 390 módulos por página. Com vários navegadores em paralelo, isso esgotava tempos de espera sem defeito no app (P-12). Os E2E passaram a usar `vite build --mode e2e` com `vite preview`: menos carga e o mesmo código da produção. O modo `e2e` só mantém a galeria `/design`.

Também: no máximo 3 navegadores na máquina local (com 4 a 6, a disputa de CPU fazia consultas de 0,1 s levarem mais de 4 s) e uma passagem de aquecimento pela demonstração antes da suíte. Nenhum tempo limite dos testes existentes foi aumentado.

## ADR-065 — Publicação no Railway

- **Um serviço só:** a API serve o build da web (`WEB_DIST_DIR`), com fallback do React para rotas de página. Mantém a mesma origem exigida pelo cookie `SameSite=Strict`, sem proxy reverso próprio nem segundo serviço pago. Vale só quando a variável existe; em desenvolvimento nada muda.
- **CSP:** o script de tema do `index.html` é liberado por hash calculado do build; `img-src` aceita `blob:` por causa da foto de perfil.
- **Migrations** rodam num passo anterior à publicação; se falharem, a versão antiga continua no ar.
- **Fotos** ficam em volume (`/data`), o que limita o serviço a uma réplica. Armazenamento de objetos fica para quando houver mais de uma.
- **E-mail:** Resend por HTTPS, porque o plano Hobby do Railway bloqueia SMTP. `MAIL_TRANSPORT=none` permite publicar antes de haver provedor, mas precisa ser escolhido de forma explícita.

## ADR-066 — Cofrinhos dentro das contas (Q-30)

- **Separação, não movimentação:** o cofrinho marca parte do saldo de uma conta. Guardar e resgatar não passam pelo ledger da conta, então saldo, extrato, gastos, resultado e previsão não mudam. A conta passa a informar também `savedCents` (em cofrinhos) e `availableCents` (saldo menos o guardado).
- **Alternativa descartada:** tratar o cofrinho como uma conta com transferências. Misturaria cofrinhos com contas em filtros e formulários e encheria o extrato de movimentos internos.
- **Guardado nunca é armazenado:** é a soma de `piggy_bank_entries`, imutável como o ledger. Um engano se desfaz com a operação oposta.
- **Só guarda o disponível:** a conta é travada antes de conferir, para dois cofrinhos não guardarem o mesmo dinheiro ao mesmo tempo.
- **Gastar não é bloqueado:** uma despesa pode levar o saldo abaixo do guardado (RF019). O disponível fica negativo e a tela avisa quanto falta.
- **Encerrar** resgata o que restar e preserva o histórico; pode ser reaberto. Excluir só vale para cofrinho nunca usado.
- **Conta arquivada:** permite resgatar e encerrar, não guardar nem criar.
- **Fora do escopo:** prazo e estimativa mensal (RF119), pausa (RF116), rendimento automático e depósito programado. Rendimento é lançado como receita na conta e depois guardado.

## ADR-067 — Pessoas e lembretes pelo WhatsApp (Q-31)

- **"Responsável":** lançamento, compra ou assinatura no cartão pode ter uma pessoa. Cada cobrança de uma assinatura herda a pessoa. Em compra já faturada (Q-17), a pessoa ainda pode mudar. Saldo, fatura e limite não mudam.
- **O que é lembrado:** lançamento pendente, pelo valor que falta, no vencimento dele. As compras no cartão entram pela receita a receber que geram (ADR-068).
- **Quando:** `WHATSAPP_REMINDER_DAYS` dias antes (padrão 3), das 9h às 20h de Brasília. Uma mensagem por pessoa e vencimento, com a soma; algo lançado depois, já dentro do prazo, gera outra só com o que é novo. Atrasados não são cobrados.
- **Agendador:** `setInterval` de 15 minutos no próprio serviço, como na ADR-060. Antes de enviar, lança as assinaturas vencidas do espaço, porque pode não ter havido acesso no dia (ADR-063).
- **Sem cobrança em dobro:** o registro e a chave de cada cobrança são gravados antes do envio, com a pessoa travada. Sem resposta do WhatsApp, fica "sem confirmação" e não repete. Só recusas (HTTP 4xx) são tentadas de novo, até 3 por dia.
- **API oficial da Meta (Cloud API):** automatizar o WhatsApp comum viola os termos e pode bloquear o número. Fora de uma conversa aberta, a API só aceita modelo aprovado, então o texto é fixo com cinco variáveis (`DEPLOY.md`). "Enviado" significa aceito pelo WhatsApp; a entrega exigiria webhook, fora do escopo.
- **Quem pode enviar:** o cadastro é aberto, e as mensagens saem do número e da conta de quem opera. Só contas em `WHATSAPP_ALLOWED_EMAILS` enviam; demonstrações, nunca. Desligado por padrão, e a tela avisa.
- **Dados de terceiros (LGPD):** excluir a pessoa apaga nome, telefone e lembretes. A auditoria não guarda esses valores, e os logs só trazem status e código do erro.

## ADR-068 — Compra de outra pessoa no cartão vira receita a receber (Q-32)

- **Uma receita por pessoa, cartão e fatura** (formato pedido pelo PO): as parcelas de compras com responsável são somadas em "Thamires Cartão X", com data e vencimento no **fechamento** da fatura. A fatura continua inteira do titular, e a compra continua contando como despesa.
- **Sempre recalculada** a partir das compras, na mesma transação e com o cartão travado: compra, edição, estorno, cancelamento, antecipação, assinatura, ciclo, nome da pessoa ou do cartão. Por isso valor, datas, descrição e pessoa não são editáveis na receita; conta, categoria e observações, sim.
- **Conta e categoria:** a conta de pagamento do cartão ou, sem ela, a mais antiga; categoria "Outros". Sem nenhuma conta, a API recusa atribuir a compra.
- **Recebido é preservado:** compra nova depois de receber deixa só a diferença pendente. Se o responsável muda, o anterior mantém só o que já pagou, e o novo deve o valor inteiro.
- **Estornos e descontos** abatem o que a pessoa ainda deve naquele cartão, do mais antigo em diante, limitados às parcelas da própria compra.
- **Cancelar a receita é perdoar a dívida:** ela não volta; compra nova na mesma fatura é cobrada. Limite conhecido: o perdão é um valor por fatura, não por compra. Se a compra perdoada for cancelada depois, ele abate as outras da mesma pessoa nessa fatura.
- **Parcelas pagas fora do Opelaris** (Q-18) não geram receita. Atribuir a pessoa a uma compra antiga gera também as receitas de faturas já fechadas.
- **Excluir a pessoa** remove as receitas que ninguém pagou e tira o nome dela da descrição das demais.
- **Lembrete:** valor total da receita e, na variável 5 do mesmo modelo, cada gasto com o valor: "Cartão X: Internet R$ 50,00; Mercado R$ 50,00". O que já foi pago ou estornado aparece como "já abatido". Se o total subir depois do aviso, sai outro, no máximo um por dia.

## ADR-069 — Receitas e despesas recorrentes em contas (Q-33)

- **Mesma recorrência, outro destino:** a tabela `recurrences` passa a ter um cartão ou uma conta, nunca os dois. Série, término, pausa, edição e lançamento sem agendador seguem a ADR-063. Uma recorrência não troca de conta para cartão.
- **Pendente até confirmar (RF098):** cada data vira um lançamento pendente, com data e vencimento iguais. O saldo só muda quando o usuário marca como pago ou recebido.
- **Lançamentos à frente:** ver ADR-070, que substituiu a regra inicial de criar só o próximo.
- **Início no passado:** até 366 dias; o usuário diz se o que venceu até hoje já foi pago. Se sim, cada um é liquidado no próprio dia, respeitando a data do saldo inicial (Q-14).
- **Previsão (RF102):** usa os lançamentos pendentes, que já cobrem todo o horizonte dela. Limites e metas também passam a contá-los no mês de cada um.
- **Conta arquivada** pausa as recorrências dela, sem retomada automática. Conta com recorrência não pode ser excluída.
- **Onde fica:** botão "Despesa/Receita recorrente" no próprio formulário e a tela `/recorrentes`, com contas e cartões juntos (`/cartoes/recorrentes` redireciona).

## ADR-070 — Meses lançados à frente nas recorrências de conta (Q-34)

- **12 meses por padrão, de 1 a 60**, escolhidos no cadastro e na edição (`months_ahead`). Na frequência diária o máximo é 12, para não criar milhares de lançamentos. O término (data ou quantidade) vale se vier antes, e existe sempre pelo menos uma data à frente.
- **Janela móvel:** o primeiro acesso do dia completa o que falta, inclusive nas recorrências cadastradas antes desta regra.
- **Editar as próximas** atualiza os mesmos lançamentos à frente (o id e o histórico ficam). Mudar o dia desloca todos; diminuir os meses ou antecipar o término remove os do fim.
- **O que o usuário mudou, pagou ou excluiu** à frente fica como está, e aquela vez não é lançada de novo. Exceção: trocar a frequência ou pausar e retomar refaz a série, e uma vez excluída pode voltar.
- **Pausar e encerrar** removem os próximos ainda intocados; retomar os recria.
- **Fim da série:** com todas as datas já lançadas, ela segue ativa até a última passar, para ainda poder ser editada ou encerrada.
- **Pessoas (Q-31):** o total em aberto e o lembrete contam só a próxima vez de cada recorrência, não o ano inteiro.
- **Cartão não muda (Q-28):** a compra só é lançada na data, porque ocuparia o limite antes da hora.
- **Na edição do lançamento** há um atalho para editar as próximas.

## ADR-071 — Receitas e despesas parceladas em contas (Q-35)

- **Cada parcela é um lançamento** pendente, uma por mês, com data e vencimento iguais: aparece no mês certo em movimentações, previsão, vencimentos, limites e metas. O saldo só muda quando cada uma é paga ou recebida.
- **Começa na parcela atual:** em "3 de 6", são lançadas da 3 à 6. As anteriores já foram pagas antes e não são criadas, para não mexer no saldo.
- **Valor da parcela (padrão) ou total:** o total é o da compra inteira, contando as parcelas já pagas, dividido como no cartão (RN007, RN025).
- **"Já foi paga"** vale só para a parcela atual.
- **Vínculo sem tabela nova:** as parcelas compartilham `installment_group_id`, com número e quantidade. Não há compra-mãe nem total armazenado; o detalhe lista as parcelas lançadas.
- **Editar, pagar e cancelar** valem para uma parcela. **Excluir** pode levar também as próximas, para desfazer um engano; as que já tiveram pagamento ficam.
- **De 2 a 120 parcelas:** acima das 48 do cartão, por causa de financiamentos.
- **Pessoas (Q-31):** todas as parcelas em aberto contam no total da pessoa, porque são uma dívida já assumida, ao contrário da recorrência (ADR-070). O lembrete segue o vencimento de cada uma.
- **Cartão não muda:** a compra parcelada no cartão já existia, com as parcelas pagas fora do Opelaris (Q-18).

## ADR-072 — Centavos da fatura e das parcelas, e estorno no cancelamento (Q-36 a Q-38)

- **Ajuste da fatura (Q-36):** o usuário informa o valor cobrado pelo banco, e a diferença vira um item `adjustment`, positivo ou negativo, com motivo opcional. Vale em fatura aberta, futura, fechada ou paga, pode ser removido e fica no histórico.
- **Limites do ajuste:** a fatura não fica negativa nem abaixo do que já foi pago. Aumentar uma fatura paga deixa a diferença em aberto.
- **Categoria:** "Outros", sem perguntar. Entra nos gastos do mês e no limite usado, porque muda o que se paga. Não entra na receita a receber de pessoas (Q-32).
- **Valor das parcelas (Q-37):** a soma tem de ser igual ao total da compra, nem mais nem menos. Parcela em fatura fechada ou com pagamento não muda; para ela, vale o ajuste da fatura. Parcela paga fora do Opelaris pode mudar, pois não está em fatura.
- **Editar a compra** mantém os valores ajustados quando só data, cartão ou dados descritivos mudam. Mudar total ou quantidade divide de novo (RN025).
- **Cancelar (Q-38):** antes, o estorno continuava como crédito mesmo depois de as parcelas saírem. Agora, parcelas e créditos ainda não faturados saem juntos, e só a diferença do que já foi faturado vira crédito: a compra soma zero nas faturas.
- **Estorno já faturado maior que as parcelas faturadas:** as próximas parcelas que ele cobriu ficam, para a diferença não sobrar como crédito.
- **Cancelamentos antigos:** a migration remove o crédito que sobrou, só em faturas abertas e sem pagamento, e registra no histórico da compra. Compras com parcelas pagas fora ficam como estão. O `down` não devolve esses créditos.

## ADR-073 — Antecipação do pagamento da fatura (Q-39)

- **Antecipar é pagar antes do fechamento:** usa o mesmo pagamento de fatura (ADR-048), sem tabela nem tipo novo. "Antecipado" é calculado: data do pagamento anterior ao fechamento.
- **Qualquer fatura em aberto:** a atual e as futuras já lançadas, total ou parcial, com quantos pagamentos o usuário quiser. Acima do restante continua bloqueado (Q-8).
- **Efeito:** sai do saldo da conta na data informada, libera o limite e não é despesa. Estornar devolve os dois.
- **Compras depois da antecipação** entram normalmente na fatura e ficam como novo valor a pagar.
- **Fatura futura com pagamento fica travada** (ADR-046): a compra parcelada que tem parcela nela só muda descrição, categoria, pessoa e observações, e essa parcela não pode ser antecipada para a fatura atual. Estornar o pagamento destrava.

## ADR-074 — Nova lista de categorias padrão (Q-40)

- **Receitas:** os itens do grupo "Receitas" são categorias principais do tipo receita, porque o tipo já faz o papel do grupo. "Outros" é a categoria de sistema.
- **"Outros" aceita subcategorias:** a lista tem "Imprevistos", "Ajustes" e outras dentro dela. Continua sem poder ser renomeada, arquivada ou excluída.
- **Contas existentes:** a categoria antiga muda de nome ou de principal no mesmo registro, então lançamentos, compras, recorrências, limites e metas acompanham. Ex.: "Moradia" vira "Habitação"; "Farmácia" vira "Medicamentos"; "Tarifas bancárias" vira "Taxas e Impostos › Taxas Bancárias". A mudança fica no histórico da categoria.
- **Mudança de principal afeta totais:** água, energia e internet saem de "Habitação" e vão para "Despesas Domésticas", e manutenção do carro vai para "Veículos". Os gastos e os limites das principais passam a seguir a divisão nova, inclusive em meses passados.
- **Sem equivalente** ("Compras", "Vendas", "Serviços", "Rendimentos", "Reembolsos"): arquivada se nunca foi usada; se tem lançamento, limite ou subcategoria, continua disponível.
- **O que o usuário criou ou renomeou não muda.** Se ele já tinha uma com o nome novo, ela é usada, e a antiga segue a regra das sem equivalente. Uma principal antiga com subcategorias do usuário não vira subcategoria.
- **Categoria da lista que estava arquivada** volta a ficar disponível.
- **Nomes repetidos:** a lista repete nomes em principais diferentes (permitido pela RF026). Por isso as telas mostram a principal junto.
- **Campo com busca:** substitui a lista simples; ignora acentos e acha pela subcategoria ou pela principal.
- **Dez ícones novos** para as categorias que não tinham um adequado.
- **Padrões automáticos:** tarifa de transferência usa "Taxas Bancárias"; encargo de fatura sugere "Juros".

## ADR-075 — "Veículos e Transporte" (Q-41)

- **Uma categoria só**, com as 13 subcategorias das duas; Combustível, Pedágio e Estacionamento existiam em ambas e viram uma.
- **Contas existentes:** "Transporte" muda de nome e recebe o que era de "Veículos": lançamentos, compras, faturas, recorrências e subcategorias, inclusive as criadas pelo usuário. "Veículos", já vazia, é removida. Tudo fica no histórico.
- **Limites nas duas no mesmo mês são somados**, também nas subcategorias repetidas.
- **O `down` não separa de novo:** não há como saber de qual das duas veio cada lançamento.
- **Sem mudança:** "Transporte" dentro de Necessidades Básicas, Trabalho, Date e Viagens.
- **Campo de categoria:** sem espaço, corta o nome da principal antes do da subcategoria.

## ADR-076 — Planos e assinaturas essenciais e opcionais (Q-42)

- **Duas categorias a mais**, com "Outros" como subcategoria comum em cada uma (editável, ao contrário do "Outros" principal). "Planos e Assinaturas" continua na lista.
- **Contas existentes:** a migration acrescenta só as duas; categorias que o usuário tenha excluído ou renomeado não voltam. Nenhum lançamento muda de categoria.

## ADR-077 — Lista final de categorias (Q-43)

- **A lista do PO substitui a anterior**, para contas novas e existentes: 22 categorias de despesa com 149 subcategorias e 11 de receita com 29. Ela passa a valer no lugar das listas da Q-40, Q-41 e Q-42.
- **Nenhum lançamento fica sem categoria.** Cada categoria que sai tem um destino na própria migration (`final-categories`). Se o destino ainda não existe, a categoria muda de nome ou de principal no mesmo registro; se já existe, lançamentos, compras, faturas e recorrências passam para ele e a antiga é removida. Tudo fica no histórico.
- **Limites e metas no mesmo mês são somados** quando duas categorias viram uma.
- **Destinos que mudam de principal:** "Habitação" e "Despesas Domésticas" → "Casa e Moradia"; "Beleza" e "Cuidados Pessoais" → "Beleza e Cuidados Pessoais"; "Presentes" → "Presentes e Doações › Outros Presentes"; IPVA e seguro do veículo → "Taxas e Impostos" e "Segurança e Seguros"; academia, internet, jogos e plano de saúde que estavam em planos → "Bem-Estar", "Casa e Moradia", "Lazer" e "Saúde"; cada item de "Necessidades Básicas" → a categoria do assunto. Os totais das principais mudam, inclusive em meses passados.
- **Sem equivalente claro:** o que estava direto em "Necessidades Básicas" vai para "Outros › Não Classificado"; "Outros" dos planos vai para "Planos e Assinaturas", sem subcategoria.
- **Categoria da lista que estava arquivada ou excluída** volta a ficar disponível, porque o PO pediu exatamente esta lista.
- **Categoria criada pelo usuário com nome fora do mapa não muda.** Subcategoria criada dentro de uma principal que sai acompanha para a nova.
- **O `down` só restaura a lista das contas novas:** não há como saber de onde veio cada lançamento.
- **Padrões automáticos:** tarifa de transferência usa "Tarifas Bancárias"; encargo de fatura segue em "Juros".

## ADR-078 — Cadastro de categoria dentro do lançamento (Q-44)

- **Mesmo modal da tela Categorias**, aberto do fim da lista do campo de categoria. O tipo (despesa ou receita) é o do lançamento e não aparece; a descrição também não, e pode ser preenchida depois em Categorias.
- **Subcategoria** é criada ao escolher a "Categoria superior", e recebe a cor dela como sugestão.
- **Só onde se lança:** despesa, receita, compra no cartão, recorrência, tarifa de transferência e encargo de fatura. Filtros, limites e exclusão de categoria não oferecem o cadastro.

## ADR-079 — Texto cortado aparece completo ao passar o mouse (Q-45)

- **Um componente só, montado no app** (`TruncatedTextTooltip`): vale para todo texto com `truncate` ou `line-clamp-*` e para os campos de seleção, inclusive em telas futuras, sem mudar cada uma.
- **Só quando está cortado:** texto que cabe não mostra nada. Aparece após 300 ms, como as outras dicas, e some ao sair, rolar, clicar ou digitar.
- **Campo de categoria:** mostra "Principal › Subcategoria" inteiro, mesmo que só uma das partes esteja cortada.
- **Por que não o `title` do navegador:** apareceria também em texto completo, demora mais e não segue o tema.
- **Toque:** não há mouse parado no celular; lá o texto completo continua no detalhe do item.
- **Campos de conta, cartão e pessoa:** nome longo é cortado em vez de alargar o formulário.

## ADR-080 — "Outras" do gráfico abre as categorias reunidas (Q-46)

- **Abre na própria lista, sem outra janela:** ao clicar em "Outras", as categorias aparecem logo abaixo, da maior para a menor, com valor e percentual do total. Ao fechar os gastos de uma, a lista continua aberta para ver a próxima.
- **Mesmos gastos das outras categorias:** clicar em uma usa o mesmo painel de lançamentos das 7 maiores.
- **Cor:** as reunidas ficam em cinza, a cor da fatia "Outras" a que pertencem; o limite de 8 cores continua.
