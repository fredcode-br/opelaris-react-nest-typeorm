# Design system

> Estado: **tokens iniciais** (Etapa 2). Componentes, layouts e padrões completos chegam na Etapa 3, seguindo `ETAPA_1_PLANEJAMENTO.md` §12–§14.

## Identidade

- Nome: Opelaris · Slogan: _Seu norte financeiro._
- Marca provisória: estrela de quatro pontas (Polaris) em quadrado arredondado verde escuro (`apps/web/src/components/brand-mark.tsx`, `public/favicon.svg`). Versão final a aprovar na Etapa 3.
- Valores: clareza, simplicidade, organização, confiança, autonomia, evolução, prosperidade.

## Paleta (implementada em `apps/web/src/styles/globals.css`)

| Token                      | Claro                    | Uso                                   | Contraste                                         |
| -------------------------- | ------------------------ | ------------------------------------- | ------------------------------------------------- |
| `brand-500`                | #29977C                  | Ícones, gráficos, foco, áreas grandes | 3,6:1 sobre branco — **não usar em texto normal** |
| `brand-600`                | #1F8069                  | Hover de botões                       | —                                                 |
| `brand-700`                | #176B57                  | Botões primários, links, texto verde  | 6,4:1 ✅                                          |
| `background`               | #F8FAFC / escuro #0B1220 | Fundo                                 | —                                                 |
| `surface`                  | #FFFFFF / #111A2E        | Cards, modais                         | —                                                 |
| `border`                   | #E2E8F0 / #1E293B        | Bordas                                | —                                                 |
| `foreground`               | #0F172A / #E2E8F0        | Texto principal                       | 17,9:1                                            |
| `muted-foreground`         | #64748B / #94A3B8        | Texto secundário (≥ 14 px)            | 4,8:1                                             |
| `success` / `success-text` | #16A34A / #15803D        | Ícones/barras / texto                 | texto ≈5:1                                        |
| `warning` / `warning-text` | #F59E0B / #B45309        | Ícones/barras / texto                 | texto ≈5:1                                        |
| `danger`                   | #DC2626                  | Erros, excedido                       | 4,8:1                                             |

Modo escuro: classe `.dark` no `<html>` (alternância na Etapa 3).

## Tipografia

Inter Variable local; números com `tabular-nums`; corpo mínimo 16 px em campos no mobile.

## Acessibilidade (meta WCAG 2.2 AA)

- Foco visível global (`outline` brand-500).
- `prefers-reduced-motion` respeitado globalmente.
- Alvos de toque ≥ 44 px (`min-h-11`).
- Estados anunciados com `role="status"` / `aria-live`.
- Cor nunca é o único indicador (receita/despesa com sinal e ícone).
- Verificação automática com axe-core em todos os testes E2E.

## Padrões de interação (base)

Estados obrigatórios em toda tela com dados: carregando, vazio (com orientação), erro (com ação de recuperação), sucesso.
