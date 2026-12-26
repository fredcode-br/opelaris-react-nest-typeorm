# Segurança

Estratégia completa aprovada: `ETAPA_1_PLANEJAMENTO.md` §11.

## Implementado (Etapa 2)

| Controle                                                                                                                    | Onde                           | Verificado por            |
| --------------------------------------------------------------------------------------------------------------------------- | ------------------------------ | ------------------------- |
| Cabeçalhos de segurança (helmet: CSP, nosniff, HSTS…), sem `x-powered-by`                                                   | `app.setup.ts`                 | teste de integração       |
| CORS com lista de origens permitidas                                                                                        | `app.setup.ts`, `CORS_ORIGINS` | teste de integração       |
| Rate limit global (`RATE_LIMIT`, 120 req/min por IP)                                                                        | `ThrottlerModule`              | —                         |
| Limite de corpo JSON 100 KB                                                                                                 | `app.setup.ts`                 | teste de integração (413) |
| Erros sem stack/SQL/mensagens internas                                                                                      | `error-response.ts`            | testes unitários          |
| Validação de entrada com Zod                                                                                                | `ZodValidationPipe`            | testes unitários          |
| Logs estruturados sem cabeçalhos, cookies, corpo ou query string; redação de `authorization`, `cookie`, `password`, `token` | `logger.options.ts`            | revisão                   |
| `x-request-id` validado (evita injeção em logs)                                                                             | `logger.options.ts`            | —                         |
| Variáveis validadas na inicialização sem expor valores                                                                      | `config/env.ts`                | testes unitários          |
| Segredos fora do git (`.env` ignorado)                                                                                      | `.gitignore`                   | —                         |
| `dangerouslySetInnerHTML` proibido                                                                                          | ESLint                         | lint                      |
| Testes de integração só em banco `*_test`                                                                                   | `test/support/test-env.ts`     | —                         |
| Scripts de instalação de dependências só com aprovação; versões com menos de 1 dia bloqueadas                               | `pnpm-workspace.yaml`          | pnpm                      |
| Auditoria de dependências no CI                                                                                             | `ci.yml`                       | CI                        |

## Implementado (Etapa 4)

| Controle                                                                                            | Onde                                                            | Verificado por                                 |
| --------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- | ---------------------------------------------- |
| Senhas com Argon2id (OWASP); 8–128 caracteres; nunca retornadas nem registradas                     | `PasswordHasher`, `User.passwordHash` (select: false)           | integração (hash no banco; resposta sem senha) |
| Login sem revelar se o e-mail existe (mesma mensagem e tempo semelhante)                            | `AuthService.login`                                             | integração                                     |
| Access token 15 min só em memória; refresh opaco em hash, rotativo, com detecção de reuso           | `SessionsService`, `auth-session.ts`                            | integração + unitário web                      |
| Cookie `HttpOnly; SameSite=Strict; Path=/api/v1/auth`, `Secure` em produção (obrigatório)           | `refresh-cookie.ts`, `env.ts`                                   | integração + unitário de configuração          |
| CSRF: cabeçalho próprio + verificação de `Origin` em refresh/logout                                 | `CookieCsrfGuard`                                               | integração (403)                               |
| Guard global: toda rota exige sessão ativa, salvo `@Public()`                                       | `JwtAuthGuard`                                                  | integração (token adulterado, logout imediato) |
| Limite estrito em login, cadastro, recuperação e reenvio                                            | throttler `auth` (`AUTH_RATE_LIMIT`)                            | integração (429 na 4ª tentativa com limite 3)  |
| Tokens de e-mail de uso único, em hash, com expiração (24 h / 30 min); "esqueci a senha" sempre 204 | `UserTokensService`                                             | integração                                     |
| Token dos links no fragmento da URL, removido da barra de endereço                                  | `use-hash-token.ts`                                             | E2E                                            |
| Troca de senha encerra as outras sessões; redefinição encerra todas; aviso por e-mail               | `UsersService`, `AuthService`                                   | integração                                     |
| Sessões de outro usuário → 404 (IDOR)                                                               | `SessionsController`                                            | integração                                     |
| Upload de foto: limite 5 MB, reprocessado (sem EXIF), servido só ao dono                            | `UsersService.setAvatar`, `StorageService` (sem path traversal) | integração                                     |
| Redirecionamento pós-login só para caminhos internos (sem open redirect)                            | `safe-redirect.ts`                                              | unitário                                       |
| Exclusão de conta imediata com senha + "EXCLUIR"; auditoria anônima (LGPD)                          | `UsersService.deleteAccount`                                    | integração + E2E                               |
| Consentimento explícito (termos e privacidade) com data e versão                                    | `registerSchema`, `users.terms_accepted_at`                     | integração                                     |
| Cache de dados limpo ao sair; logout propagado entre abas                                           | `AuthProvider`, `auth-session.ts`                               | revisão                                        |

## Implementado (Q-31, lembretes pelo WhatsApp)

| Controle                                                  | Onde                                              | Verificado por            |
| --------------------------------------------------------- | ------------------------------------------------- | ------------------------- |
| Só contas liberadas enviam mensagens; demonstrações nunca | `WhatsAppService.isActiveFor`, `RemindersService` | unitário + integração     |
| Telefone, nome e valores fora dos logs e da auditoria     | `WhatsAppService`, `PeopleService`                | unitário (erro) + revisão |
| Excluir pessoa ou conta apaga telefone e lembretes        | migration `people`                                | integração                |

## Próximas etapas

- Etapa 5 em diante: isolamento por workspace com teste de IDOR em todos os endpoints de dados financeiros (CT003).
- Etapa 9: provedor de e-mail configurado (Resend), revisão jurídica de termos/privacidade (L-16).
- Etapa 9: revisão completa, HTTPS/HSTS em produção, política de privacidade e termos (LGPD).

## Proibições

Nunca armazenar número completo de cartão, CVV ou senhas bancárias. Nunca registrar em log senhas, tokens, cookies ou valores financeiros. Nunca usar dados reais no ambiente demonstrativo.
