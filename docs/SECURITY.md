# Segurança

Estratégia completa aprovada: `ETAPA_1_PLANEJAMENTO.md` §11.

## Implementado (Etapa 2)

| Controle                                                                                                                    | Onde                           | Verificado por                     |
| --------------------------------------------------------------------------------------------------------------------------- | ------------------------------ | ---------------------------------- |
| Cabeçalhos de segurança (helmet: CSP, nosniff, HSTS…), sem `x-powered-by`                                                   | `app.setup.ts`                 | teste de integração                |
| CORS com lista de origens permitidas                                                                                        | `app.setup.ts`, `CORS_ORIGINS` | teste de integração                |
| Rate limit global (120 req/min por IP)                                                                                      | `ThrottlerModule`              | — (limites específicos na Etapa 4) |
| Limite de corpo JSON 100 KB                                                                                                 | `app.setup.ts`                 | teste de integração (413)          |
| Erros sem stack/SQL/mensagens internas                                                                                      | `error-response.ts`            | testes unitários                   |
| Validação de entrada com Zod                                                                                                | `ZodValidationPipe`            | testes unitários                   |
| Logs estruturados sem cabeçalhos, cookies, corpo ou query string; redação de `authorization`, `cookie`, `password`, `token` | `logger.options.ts`            | revisão                            |
| `x-request-id` validado (evita injeção em logs)                                                                             | `logger.options.ts`            | —                                  |
| Variáveis validadas na inicialização sem expor valores                                                                      | `config/env.ts`                | testes unitários                   |
| Segredos fora do git (`.env` ignorado)                                                                                      | `.gitignore`                   | —                                  |
| `dangerouslySetInnerHTML` proibido                                                                                          | ESLint                         | lint                               |
| Testes de integração só em banco `*_test`                                                                                   | `test/support/test-env.ts`     | —                                  |
| Scripts de instalação de dependências só com aprovação; versões com menos de 1 dia bloqueadas                               | `pnpm-workspace.yaml`          | pnpm                               |
| Auditoria de dependências no CI                                                                                             | `ci.yml`                       | CI                                 |

## Próximas etapas

- Etapa 4: Argon2id, JWT de 15 min, refresh opaco rotativo com detecção de reuso, sessões revogáveis, cookies `HttpOnly; Secure; SameSite=Strict`, verificação de `Origin` nos endpoints com cookie, rate limits específicos (login, cadastro, recuperação, demo), tokens de e-mail com hash e expiração, respostas que não revelam e-mails cadastrados.
- Isolamento por workspace com teste de IDOR em todos os endpoints (CT003).
- Etapa 9: revisão completa, HTTPS/HSTS em produção, política de privacidade e termos (LGPD).

## Proibições

Nunca armazenar número completo de cartão, CVV ou senhas bancárias. Nunca registrar em log senhas, tokens, cookies ou valores financeiros. Nunca usar dados reais no ambiente demonstrativo.
