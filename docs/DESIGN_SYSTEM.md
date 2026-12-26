# Design system

> Estado: **Etapa 3 concluída** (14/12/2026). Galeria viva em `http://localhost:5173/design` (somente em desenvolvimento; não entra no build de produção).

Princípio: _sofisticado por dentro, simples por fora_. Usabilidade > estética.

## Identidade

- Nome: Opelaris · Slogan: _Seu norte financeiro._
- **Marca (aprovada pelo PO em 14/12/2026):** estrela de quatro pontas (Polaris) com a ponta norte mais longa — a orientação —, em quadrado arredondado verde. `components/brand/logo.tsx` (`LogoMark`, `Logo`) e `public/favicon.svg`.
- Valores: clareza, simplicidade, organização, confiança, autonomia, evolução, prosperidade.

## Base técnica

Tailwind CSS 4 + componentes **shadcn/ui** (estilo new-york, sobre Radix UI) copiados para `src/components/ui/` e ajustados (alvos de toque, foco, cores). Ícones lucide-react. Avisos com sonner. Formulários com React Hook Form + Zod. Gráficos com Recharts 3.

## Tokens (`src/styles/globals.css`)

Nomes no padrão shadcn (`--primary`, `--muted-foreground`...), expostos ao Tailwind por `@theme inline` (`bg-primary`, `text-muted-foreground`...).

| Token                          | Claro             | Escuro            | Uso / contraste                                                        |
| ------------------------------ | ----------------- | ----------------- | ---------------------------------------------------------------------- |
| `background`                   | #F8FAFC           | #0B1220           | Fundo da página                                                        |
| `card` / `popover`             | #FFFFFF           | #111A2E           | Superfícies                                                            |
| `foreground`                   | #0F172A           | #E2E8F0           | Texto principal (≥ 15:1)                                               |
| `muted-foreground`             | #586679           | #A3B1C4           | Texto secundário (≥ 5,5:1 nas superfícies)                             |
| `primary`                      | #176B57           | #3CC3A0           | Botões e links (6,4:1 sobre branco)                                    |
| `brand`                        | #29977C           | #3CC3A0           | Ícones, barras e áreas grandes — **não usar em texto** (3,6:1)         |
| `ring`                         | #29977C           | #3CC3A0           | Anel de foco (3 px, 70%)                                               |
| `border` / `input`             | #E2E8F0 / #8291A5 | #243049 / #5B6B87 | Bordas; borda de campo com 3,2:1 (WCAG 1.4.11)                         |
| `income`                       | #15803D           | #4ADE80           | Valores de entrada (sempre com "+")                                    |
| `expense`                      | = texto           | = texto           | Valores de saída (sempre com "-"); vermelho reservado a atraso/excesso |
| `destructive`                  | #DC2626           | #F87171           | Excluir, erro, limite excedido                                         |
| `success` / `warning` / `info` | —                 | —                 | Estados; sempre com ícone + texto                                      |
| `--chart-*`                    | ver abaixo        |                   | Gráficos                                                               |

Raio base `--radius: 0.625rem`; sombras `xs/sm/md` discretas; curva `--ease-standard`.

## Tema claro/escuro

- Preferência: Claro, Escuro ou Automático (segue o sistema). Salva em `localStorage` (`opelaris-theme`); "Automático" remove a chave.
- Script inline no `index.html` aplica a classe `.dark` antes do React (sem piscar). `ThemeProvider`/`useTheme` em `providers/theme-provider.tsx`.
- Troca pelo cabeçalho (ícone sol/lua) e em **Configurações → Aparência**.

## Tipografia

Inter Variable local (sem CDN, ADR-013). Títulos `text-2xl/3xl font-semibold`; corpo 16 px; valores com `tabular-nums` (`[data-money]`).

## Layout (`src/layouts/`)

- **Desktop (≥ 768 px):** barra lateral fixa (expandida 256 px ou recolhida 72 px com tooltips; escolha persistida em `opelaris-sidebar-collapsed`; sem escolha salva, começa recolhida abaixo de 1024 px), cabeçalho com "Novo lançamento", tema e menu da conta. Conteúdo até 1152 px.
- **Celular (< 768 px):** cabeçalho com marca, **navegação inferior** (Início, Movimentações, **+** central, Planejamento, Mais) com área segura do iPhone; "Mais" abre painel com Contas, Cartões, Gastos e Configurações.
- **Lançamento rápido (RF061):** painel com Despesa, Receita, Transferência e Compra no cartão, aberto pelo cabeçalho ou pelo "+". As opções ficam desabilitadas com "Em breve" até os formulários das Etapas 5 e 6.
- **Telas pequenas:** nada rola na horizontal a partir de 320 px. Grades de uma coluna usam `grid-cols-[minmax(0,1fr)]` (sem isso, o conteúdo alarga a página). Valores em dinheiro nunca são cortados com reticências: diminuem ou descem de linha. Linhas de apoio quebram em vez de cortar.
- **Diálogos e painéis:** no máximo a altura da tela, com rolagem interna (celular deitado). No toque, botões, abas e itens de menu crescem (`pointer-coarse`).
- Link "Pular para o conteúdo", `<main id="conteudo">`, títulos de aba por página (`useDocumentTitle`).
- Rotas ainda não implementadas mostram "Em construção" com a etapa de entrega (sem dados fictícios).

## Componentes

| Componente                  | Arquivo                                | Observações                                                                             |
| --------------------------- | -------------------------------------- | --------------------------------------------------------------------------------------- |
| Base shadcn (26)            | `components/ui/*`                      | Button (h-10, 44 px em toque), Input, Select, Dialog, AlertDialog, Sheet, Tabs...       |
| `MoneyValue`                | `components/money/money-value.tsx`     | Sinal + cor; neutral/income/expense/auto                                                |
| `MoneyInput`                | `components/money/money-input.tsx`     | Estilo calculadora (dígitos entram pela direita), teclado numérico, colar "1.250,90"    |
| `BudgetProgress`            | `components/money/budget-progress.tsx` | Limite/meta; realizado + comprometido hachurado; **situação e saldo vêm da API**        |
| `StatusBadge`               | `components/feedback/status-badge.tsx` | Pendente, Parcial, Pago, Recebido, Atrasado, Cancelado, Aberta, Fechada (ícone + texto) |
| `EmptyState` / `ErrorState` | `components/feedback/*`                | Vazio sempre orienta o próximo passo; erro sempre oferece "Tentar novamente"            |
| `KpiCard`                   | `components/data/kpi-card.tsx`         | Indicador com carregamento e link opcional para o detalhamento (RF060)                  |
| `CategoryIcon`              | `components/data/category-icon.tsx`    | 35 ícones e 10 cores seguras (`category-palette.ts`), nomes salvos no banco             |
| `PeriodPicker`              | `components/data/period-picker.tsx`    | ‹ mês › + grade de meses; atravessa anos (`shiftYearMonth` em `@opelaris/shared`)       |
| `DataTable` + `Pagination`  | `components/data/data-table.tsx`       | Tabela com 640 px ou mais no próprio espaço, cartões abaixo disso; clicável por teclado |
| `FilterPanel`               | `components/data/filter-panel.tsx`     | Pesquisa sempre visível; no celular os filtros abrem pelo botão "Filtrar"               |
| `PageHeader`                | `components/layout/page-header.tsx`    | Título + descrição + ações                                                              |
| `FormField`                 | `components/form/form-field.tsx`       | Rótulo, ajuda e erro ligados por `aria-describedby`; `aria-invalid`/`aria-required`     |
| Gráficos                    | `components/charts/*`                  | `CategoryDonut`, `IncomeExpenseChart`, `BalanceChart`, `ChartCard`, `ChartLegend`       |

## Padrão de formulário

React Hook Form + `zodResolver` com os **mesmos esquemas Zod** da API (`@opelaris/shared`). Cada campo usa `FormField`; valores com `MoneyInput` via `Controller`; datas com `<input type="date">` nativo (melhor teclado no celular). Mensagens em pt-BR no esquema. Envio desabilita o botão; sucesso e erro informados por toast. Exemplo completo na galeria.

## Gráficos

Método da skill de visualização de dados; paleta **validada** com `validate_palette.js` (daltonismo, contraste, faixa de luminosidade) nos dois temas, contra as superfícies #FFFFFF e #111A2E.

- **Categórica (`--chart-1…8`)**: ordem fixa (azul, laranja, água, amarelo, magenta, verde, violeta, vermelho); a cor segue a categoria, nunca a posição. Da 9ª categoria em diante → "Outras" (cinza `--chart-other`).
- **Receitas × despesas**: `--chart-income` (#29977C / #2FAE8C) e `--chart-expense` (#E0601E / #E76624): aprovadas em todas as verificações nos dois temas.
- **Saldo**: uma série; realizado em linha contínua e previsto **tracejado** (RF059).
- Um único eixo Y; grade discreta; barras com cantos de 4 px; linhas de 2 px; tooltip com valor em destaque.
- Acessibilidade: legenda visível, rosca acompanhada de lista com valores e percentuais, botão **"Ver tabela"** em todo gráfico. A camada de teclado do Recharts foi desligada (o SVG ficaria focável dentro de área `aria-hidden`); a tabela é a alternativa acessível.
- Cores com contraste < 3:1 no tema claro (laranja, água, amarelo, magenta) exigem rótulos/tabela — já garantidos pela lista e pela tabela.

## Acessibilidade (meta WCAG 2.2 AA)

- Foco visível (anel de 3 px), link para pular ao conteúdo, ordem de tabulação natural.
- Alvos de toque ≥ 44 px em dispositivos de toque (`pointer-coarse:`).
- Cor nunca é o único indicador (sinais +/-, ícones, texto nas situações).
- `prefers-reduced-motion` respeitado; animações curtas (≤ 250 ms).
- **axe-core sem violações** em Início, Movimentações, Configurações, galeria e 404, nos temas claro e escuro, desktop e celular (20 verificações por execução).

## Estados obrigatórios

Toda tela com dados: carregando (skeleton com `role="status"`), vazio (com orientação), erro (com recuperação), sucesso (toast).
