# Progresso

Última atualização: 01/01/2027 — "Outras" do gráfico abre as categorias reunidas (Q-46).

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

### Etapa 4 — Autenticação e usuários ✅

- Banco: migration `identity-and-access` (usuários, workspaces, vínculos, sessões, tokens de e-mail, auditoria), com `down` testado.
- API: cadastro (cria o ambiente "Pessoal"), login, "manter conectado", renovação com rotação e detecção de reuso, logout, guard global, CSRF nos endpoints com cookie, limite estrito de tentativas, confirmação de e-mail (não bloqueante), recuperação de senha, perfil (nome, telefone, foto), troca de e-mail confirmada no novo endereço, troca de senha, dispositivos conectados, exclusão imediata da conta com auditoria anônima. E-mails por arquivo (dev), SMTP (produção) ou memória (testes).
- Web: telas Entrar, Criar conta, Recuperar senha, Criar nova senha, Confirmar e-mail/novo e-mail, Termos e Privacidade (preliminares); rotas protegidas com retorno ao destino; sessão em memória com renovação automática e logout entre abas; aviso para confirmar o e-mail; menu da conta com nome, foto e "Sair"; Configurações com Perfil, E-mail, Senha, Dispositivos conectados, Aparência e Excluir conta.
- `@opelaris/shared`: telefone brasileiro (E.164), esquemas e contratos de autenticação.
- Testes: shared 39, API 21 unitários + 37 de integração, web 53, E2E 70 (+4 por dispositivo) com a API real.

### Etapa 5 — Contas, categorias e movimentações ✅

- Banco: migration `financial-core` (contas, categorias, lançamentos, pagamentos, transferências, ajustes e o ledger imutável `account_entries`), FKs compostas por workspace, triggers de hierarquia de categorias e de imutabilidade do ledger, categorias padrão por função SQL (também para contas já existentes); `down` testado.
- API: contas (saldo calculado, total consolidado, arquivar/reativar, excluir sem movimentações, ajuste de saldo, extrato com saldo corrente e filtros), categorias (árvore de um nível, "Outros" de sistema, arquivar em cascata, excluir reclassificando), receitas e despesas (pagamento total/parcial, estorno de um pagamento, cancelamento, exclusão de pendentes, edição com recálculo — Q-13 a Q-15), transferências (efetivada ou agendada, tarifa vinculada, efetivar, estornar, editar), histórico de alterações em pt-BR e isolamento 404 em todos os endpoints. Trava de linha + versão contra edições concorrentes.
- Web: telas Movimentações (receitas e despesas com filtros, pesquisa, situação "Atrasada", paginação; transferências), Contas (total, ativas e arquivadas), Extrato da conta (mês, saldo inicial/final, saldo após cada linha) e Categorias (abas, árvore, arquivadas); formulários em painel lateral (receita, despesa, transferência, conta, ajuste, categoria, pagamento), detalhes com pagamentos e histórico, duplicar; lançamento rápido abre receita, despesa e transferência de qualquer tela. Novo item de menu "Categorias".
- `@opelaris/shared`: esquemas e contratos financeiros, `addDays`.
- Testes: shared 45, API 21 unitários + 61 de integração, web 53, E2E 84 (+4 por dispositivo) com a API real.

### Etapa 6 — Cartões de crédito, faturas e parcelas ✅

- **Banco:** migration `credit-cards` com `down` testado.
  - Tabelas novas: cartões, segmentos de ciclo, faturas, compras, itens de fatura e pagamentos de fatura.
  - Ledger ganhou o tipo `invoice_payment`.
- **API:**
  - **Cartões** (RF063–RF072):
    - limite usado e disponível calculados;
    - melhor dia de compra;
    - arquivar, reativar e excluir sem histórico;
    - mudança de ciclo com escolha "fatura atual" ou "a partir da próxima" (Q-16).
  - **Faturas** (RF073–RF082):
    - criadas e fechadas automaticamente pelo ciclo;
    - situação calculada e "vencida";
    - pagamento integral, parcial ou antecipado com conta;
    - estorno do pagamento, encargos manuais, crédito transportado.
  - **Compras e parcelas** (RF083–RF093):
    - centavos distribuídos nas primeiras parcelas;
    - limite comprometido pelo total, com confirmação acima do limite;
    - edição com as restrições da Q-17;
    - parcelas pagas fora do Opelaris (Q-18);
    - estorno parcial, cancelamento e antecipação com desconto;
    - histórico.
  - Isolamento 404 em todos os endpoints novos.
- **Web:**
  - tela Cartões (totais, limite com barra, fatura atual, melhor dia, faturas vencidas);
  - tela do cartão (navegador de faturas anteriores, atual e futuras; detalhe da fatura com pagamento, encargos e estornos; compras com filtros);
  - formulário do cartão com a pergunta da Q-16;
  - formulário de compra com prévia das faturas e sugestão de parcelas já pagas;
  - detalhe da compra com parcelas, créditos e ações;
  - "Compra no cartão" habilitado no lançamento rápido;
  - extrato com "Pagamentos de fatura".
- **`@opelaris/shared`:** cálculo do ciclo (`card-cycle.ts`), esquemas e contratos de cartões, compras e faturas.
- **Testes:** shared 57, API 21 unitários + 80 de integração, web 53, E2E 92 (+4 por dispositivo) com a API real.

### Etapa 7 — Planejamento ✅

- **Banco:** migration `planning` com `down` testado.
  - Tabela `budgets` (único por espaço, categoria, mês e tipo).
  - Visão `finance_facts` (ADR-053).
- **API:**
  - **Gastos por categoria** (RF133, RN021, RN034):
    - realizado e previsto por categoria e subcategoria;
    - comparação com outro mês;
    - detalhamento dos lançamentos.
  - **Limites e metas** (RF104–RF111, RF134):
    - criar, alterar o valor, excluir e histórico;
    - indicadores e situação calculados (Q-19); recebido × previsto nas metas (RN033);
    - totais sem dupla contagem (RN027);
    - repetir nos próximos meses e copiar do mês anterior (Q-21).
  - Isolamento 404 em todos os endpoints novos.
- **Web:**
  - tela **Gastos por categoria**: despesas ou receitas, comparação, rosca com tabela, subcategorias e detalhamento;
  - tela **Planejamento**: totais, barras de progresso, ações de cada limite ou meta;
  - **sino de avisos** no cabeçalho e aviso na hora ao passar de 80%, 100% ou do limite (sem bloquear).
- **`@opelaris/shared`:** esquemas e contratos de planejamento; `yearMonthKey`, `parseYearMonth` e `monthBounds`.
- **Testes:** shared 62, API 21 unitários + 94 de integração, web 58; E2E da etapa (planejamento, navegação e acessibilidade) 78 (+4 por dispositivo). Suíte E2E completa: ver relatório da etapa.

### Etapa 8 — Dashboard, previsão, vencimentos e demonstração ✅

- **Banco:** migration `demo` com `down` testado (`users.is_demo`, `users.demo_expires_at`).
- **API:**
  - `/dashboard/summary`, `/facts`, `/evolution`, `/forecast` e `/upcoming` (ADR-057 a 059 e 061);
  - filtros de conta, cartão e situação também em `/analytics/categories`;
  - `/auth/demo` e `/auth/demo/end`, com dados criados pelos próprios serviços e limpeza automática (ADR-060).
- **Web:**
  - **Início** virou o dashboard: indicadores com detalhamento, vencimentos, rosca por categoria ou subcategoria, limites e metas, evolução, previsão, últimas movimentações e atalhos;
  - sino também avisa atrasos e vencimentos de hoje e amanhã (Q-24);
  - "Explorar demonstração" na entrada, faixa com prazo e saída, configurações restritas (Q-25).
- **Removido:** quadro "Status do sistema", provisório da Etapa 2, que só aparecia na tela inicial antiga. O endpoint `/health` continua.
- **Testes:** shared 65, API 21 unitários + 104 de integração, web 61, E2E 106 (+4 ignorados por dispositivo). A demonstração também foi criada com o relógio em 7 datas de borda (dia 1º, 31, 28 e 29/02, fechamento e vencimento da fatura), em verificação manual.

### Ajustes pedidos pelo PO em 23/12/2026 ✅

- **Compra recorrente no cartão** (Q-27 a Q-29): cadastro a partir da nova compra, tela Cartões → Recorrentes, pausar, retomar, encerrar, editar as próximas, vínculo com as compras e previsão (ADR-063).
- **Valor ao duplicar:** apagar o valor voltava ao original em todos os formulários com dinheiro; corrigido. Digitar sobre o texto selecionado agora substitui.
- **Fechamento do cartão:** opção de corrigir o ciclo cadastrado errado e recalcular as compras antigas (Q-26, ADR-062).
- **Seleção de categorias:** a lista abre junto ao campo, com altura estável, e os filtros voltam a "Todas as categorias".
- **Categorias:** subcategorias recolhidas, com "Expandir todas" e "Recolher todas"; a escolha é lembrada no navegador.
- **Corrigido de passagem:** um link válido de confirmação de e-mail ou de nova senha às vezes aparecia como "inválido ou expirado" (defeito da Etapa 4: o código era apagado do endereço durante a renderização); agora com teste.
- **Corrigido de passagem:** excluir categoria reclassificando gravava o histórico dos lançamentos sem identificação e contava errado.

### Responsividade revisada em 26/12/2026 ✅

- Todas as telas conferidas com os dados da demonstração, de 320 a 1440 px, e os diálogos também no celular deitado.
- **Rolagem lateral corrigida** em Contas, Gastos por categoria, Início, Cartão e Recorrentes. Os testes antigos não pegavam porque usavam contas vazias; `e2e/responsive.spec.ts` usa a demonstração.
- **Planejamento:** o nome da categoria sumia no celular; agora aparece inteiro.
- **Valores cortados** nos indicadores de Cartões e Planejamento no tablet; corrigidos.
- **Diálogos** maiores que a tela no celular deitado; agora rolam por dentro.
- **Filtros** de Movimentações e de compras do cartão recolhidos no celular, como na tela inicial.
- **Tablet:** o menu lateral começa recolhido, até a pessoa escolher.

### Cofrinhos nas contas (Q-30) ✅

- **Banco:** migration `piggy-banks` com `down` testado.
- **API:** criar, editar, guardar, resgatar, encerrar, reabrir, excluir e histórico; contas informam o valor em cofrinhos e o disponível (ADR-066).
- **Web:** seção "Cofrinhos" na página da conta, com objetivo e progresso; a lista de contas mostra o disponível quando há dinheiro guardado.
- **Demonstração:** dois cofrinhos na poupança.

### Pessoas e lembretes pelo WhatsApp (Q-31) ✅

- **Banco:** migration `people` com `down` testado.
- **API:** cadastro de pessoas; pessoa em lançamentos, compras e assinaturas; lembretes automáticos (ADR-067).
- **Web:** página "Pessoas" e campo "Responsável" nos formulários.
- **Cartão (Q-32):** as compras de outra pessoa viram uma receita a receber por fatura, no fechamento (ADR-068). Migration `card-receivables` com `down` testado.
- **Falta:** ligar o envio pelo WhatsApp, que depende da conta do PO na Meta (`DEPLOY.md`).
- **Demonstração:** uma pessoa fictícia; nunca envia mensagens.
- **Falta para enviar de verdade:** P-13.

### Recorrência em receitas e despesas (Q-33)

- **Pedido do PO (26/12/2026):** a opção de recorrência no cadastro de despesa e receita; no cartão ela já existia (Q-27).
- **No formulário:** "Despesa recorrente" ou "Receita recorrente", levando o que já foi digitado. A tela Recorrentes reúne contas e cartões.
- **Regras (ADR-069 e ADR-070):** os próximos 12 meses já ficam pendentes, e a quantidade pode mudar (Q-34); o usuário confirma cada pagamento. Migration `account-recurrences` com `down` testado.

### Receitas e despesas parceladas (Q-35)

- **Pedido do PO (27/12/2026):** parcelar uma movimentação de conta, escolhendo a parcela atual ("03 de 06").
- **No formulário:** "Despesa parcelada" ou "Receita parcelada", com parcela atual, total de parcelas, valor da parcela ou total, e uma prévia do que será lançado.
- **Regras (ADR-071):** uma parcela por mês, pendente; as anteriores à atual não são lançadas. Migration `transaction-installments` com `down` testado.

### Centavos da fatura e das parcelas, e estorno no cancelamento (Q-36 a Q-38)

- **Pedido do PO (01/01/2027):** ajustar o valor da fatura (ex.: −1 centavo), ajustar o valor de cada parcela sem passar do total e corrigir o estorno que ficava depois de cancelar a compra.
- **Fatura:** "Ajustar valor" pede o valor cobrado pelo banco e lança a diferença, que pode ser removida.
- **Compra:** "Ajustar valores" nas parcelas, com a soma conferida na hora e um atalho que acerta a diferença na última.
- **Regras (ADR-072).** Migration `invoice-adjustments` com `down` testado; ela também remove os estornos que sobraram de cancelamentos antigos em faturas abertas.

### Antecipação do pagamento da fatura (Q-39)

- **Pedido do PO (01/01/2027):** lançar a antecipação do pagamento da fatura, parcial ou total.
- **Fatura:** antes do fechamento, o botão é "Antecipar pagamento", com a escolha "Total" ou "Parcial"; faturas futuras também aceitam. O pagamento aparece como "Antecipado" e pode ser estornado.
- **Regras (ADR-073).** Sem migration.

### Nova lista de categorias e subcategorias (Q-40)

- **Pedido do PO (01/01/2027):** 23 categorias de despesa com 158 subcategorias e 5 categorias de receita, para contas novas e existentes.
- **Contas existentes:** as antigas viram as equivalentes, com os lançamentos (escolha do PO). Migration `default-categories` com `down` testado.
- **Campo de categoria:** ganhou busca sem acentos, porque a lista ficou longa, e mostra a principal junto ("Veículos › Manutenção"), porque há nomes repetidos.
- **Regras (ADR-074).**

### Veículos e Transporte (Q-41)

- **Pedido do PO (01/01/2027):** juntar as duas categorias; a lista passa a 22 categorias de despesa com 155 subcategorias.
- **Contas existentes:** a migration `vehicles-and-transport` (com `down` testado) junta também os lançamentos, limites e subcategorias repetidas — ADR-075.

### Planos e assinaturas essenciais e opcionais (Q-42)

- **Pedido do PO (01/01/2027):** duas categorias novas, com 9 e 10 subcategorias, para contas novas e existentes; a lista passa a 24 categorias de despesa com 174 subcategorias.
- **Migration** `essential-and-optional-plans` com `down` testado — ADR-076.

### Lista final de categorias (Q-43)

- **Pedido do PO (01/01/2027):** lista que substitui a anterior, com 22 categorias de despesa (149 subcategorias) e 11 de receita (29).
- **Migration** `final-categories`: passa lançamentos, compras, recorrências, limites e metas das categorias que saem para as equivalentes, sem perder nenhum — ADR-077.
- Tarifa de transferência e dados de demonstração usam os nomes novos.

### Cadastro de categoria dentro do lançamento (Q-44)

- **Pedido do PO (01/01/2027):** abrir um modal para cadastrar categoria e subcategoria ao lançar despesa, receita ou compra no cartão, quando a desejada não existe.
- **Campo de categoria:** "Nova categoria ou subcategoria" no fim da lista. O que foi buscado vira o nome, e a categoria criada já fica escolhida.
- Sem migration e sem mudança na API — ADR-078.

### Texto completo ao passar o mouse (Q-45)

- **Pedido do PO (01/01/2027):** texto cortado na tela (nome de categoria, conta, descrição) aparece completo ao parar o mouse. Vale para o app todo, com um componente só — ADR-079.
- Campos de conta, cartão e pessoa com nome longo não alargam mais o formulário.

### Correção: detalhes do gráfico de categorias

- Ao passar o mouse na rosca de gastos por categoria, os detalhes da fatia ficavam atrás do total no centro. Agora ficam por cima, no Início e em Gastos.

### Categorias reunidas em "Outras" (Q-46)

- **Pedido do PO (01/01/2027):** clicar em "Outras" mostra quais são as categorias, e clicar em uma mostra os gastos dela. Vale para o Início (categorias e subcategorias) e para Gastos por categoria — ADR-080.

## Em andamento

Etapa 9: publicação no Railway (`DEPLOY.md`, ADR-065). As revisões de segurança, desempenho e usabilidade da etapa ainda não foram feitas.

## Pendências

| #    | Pendência                                                                | Motivo                                                                                                        | Ação                                                                  |
| ---- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| P-3  | `docker-compose.yml` não validado localmente                             | Sem Docker na máquina                                                                                         | Validado indiretamente pelo CI (mesma imagem) ou quando houver Docker |
| P-5  | Atualizar o documento oficial v0.3 (Express → NestJS, decisões Q-1…Q-12) | Documento é do PO                                                                                             | Próxima revisão do documento                                          |
| P-8  | E-mail de produção sem provedor configurado                              | Resend pronto no código; falta conta, domínio verificado e chave                                              | PO cria a conta; ver `DEPLOY.md`                                      |
| P-9  | Termos de uso e política de privacidade em versão preliminar             | L-16: precisam de revisão jurídica antes da publicação                                                        | Revisão pelo PO/jurídico antes da Etapa 9                             |
| P-12 | E2E intermitentes por tempo esgotado: resolvida em 23/12/2026            | Disputa de CPU entre navegadores, API e Vite de desenvolvimento; e um defeito real no link de e-mail (abaixo) | Web compilada, 3 navegadores e aquecimento (ADR-064); observar        |
| P-11 | Envio de foto não tem teste E2E (coberto na integração)                  | Seleção de arquivo pelo navegador não automatizada nesta etapa                                                | Avaliar na Etapa 9                                                    |
| P-13 | Envio pelo WhatsApp desligado; nunca testado contra a API real           | Falta conta comercial na Meta, número e modelo aprovado                                                       | PO escolhe o serviço e cria a conta; ver `DEPLOY.md`                  |

## Problemas identificados

- Etapa 8:
  - a tela inicial transbordava na horizontal no celular (grade sem coluna definida); corrigido e coberto em `dashboard.spec` com o painel cheio, a 360 px;
  - iniciar a demonstração não tinha proteção CSRF (a rota não recebe corpo JSON); agora usa o mesmo guard de renovar e sair;
  - meta atingida exatamente mostrava "Superou em -R$ 0,00" (Etapa 7); agora "Meta cumprida";
  - o nome acessível do sino ("Avisos (2)") não continha o texto visível para o axe (WCAG 2.5.3); agora "2 avisos".
- Etapa 7:
  - a barra de progresso arredondava o percentual (79,98% virava "80%" com situação "dentro do limite"); passou a usar o percentual da API (ADR-056);
  - o resumo do histórico dizia "descrição alterado": a concordância agora segue o gênero do campo;
  - o `formatYearMonth` compartilhado colidia com o da web (rótulo "Dezembro de 2026"): renomeado para `yearMonthKey`.

- Etapa 6:
  - o `|` dentro de código quebrava a linha do histórico na tabela de API.md (agora escapado);
  - editar o provedor do lançamento rápido com o Vite aberto gera um erro de contexto só até recarregar a página (efeito do recarregamento a quente, sem impacto no build);
  - expressões regulares de E2E com "R$ 50,00" precisam aceitar o espaço sem quebra (`\s`).

- Etapa 5: o PostgreSQL fixa `now()` no início da transação, embaralhando a ordem de eventos do histórico gravados juntos (corrigido com `clock_timestamp()`, ADR-039); o driver `pg` convertia `date` em `Date` com fuso (lido como texto, ADR-040); "Esqueci minha senha" no E2E às vezes preenchia o campo da tela anterior (teste agora espera a troca de tela).

- Etapa 4: `getByLabel` exato não casa com rótulos que têm o asterisco de obrigatório (E2E usam o papel `textbox`); axe acusou as iniciais visíveis no botão com `aria-label` (trocado por texto oculto); o `multer` não é dependência direta (tipo local do arquivo recebido).
- shadcn CLI adicionou um pacote npm inexistente "cn" e o next-themes: removidos (imports para `@/lib/cn`; tema próprio).
- Vite 8 bloqueia dois servidores de desenvolvimento do mesmo projeto: E2E usa `--bypass-lock` (porta própria).
- axe encontrou: SVG do Recharts focável dentro de área oculta, `aria-label` em `div` sem papel e etiquetas de situação com contraste < 4,5:1 — todos corrigidos.

- PowerShell 5.1 corrompe acentos ao gravar com `Set-Content` (corrigido; regra registrada no CLAUDE.md).
- `nestjs-zod` sem suporte ao NestJS 12 → pipe próprio (ADR-002).
- Jest × ESM do NestJS 12 → Vitest na API (ADR-003).

## Próximas etapas

1. Etapa 8 — Dashboard, previsão, vencimentos e ambiente demonstrativo (inclui RF135: limites e metas no dashboard).

## Histórico

- 26/12/2026: P-2 resolvida (CI aprovado na `main`), P-4 resolvida (`Dockerfile` único) e P-10 resolvida (fotos em volume, ADR-065).
- 14/12/2026: P-7 resolvida — "Compra no cartão" habilitado no lançamento rápido (Etapa 6).
- 14/12/2026: P-6 resolvida — marca (estrela Polaris) aprovada pelo PO.
- 14/12/2026: P-1 resolvida — PostgreSQL 19 instalado; migrations e testes de integração executados com sucesso. CI e Docker Compose alinhados ao PostgreSQL 19 (ADR-014).
