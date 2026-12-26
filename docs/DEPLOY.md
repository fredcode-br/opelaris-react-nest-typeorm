# Publicação (Railway)

Um serviço (`Dockerfile` na raiz) serve o app web e a API na mesma origem; um PostgreSQL gerenciado no mesmo projeto; um volume em `/data` para as fotos de perfil (ADR-065).

## Configuração do serviço

| Item                | Valor                                                          |
| ------------------- | -------------------------------------------------------------- |
| Origem              | este repositório, `Dockerfile` da raiz                         |
| Antes de publicar   | `node dist/database/migrate.js up` (aplica as migrations)      |
| Região              | `us-east4`, igual à do banco (a mais próxima do Brasil em uso) |
| Verificação (saúde) | `/api/v1/health`                                               |
| Volume              | `/data`                                                        |
| Réplicas            | 1 (o volume e o limite de tentativas são por instância)        |

## Variáveis

| Variável                  | Valor em produção                                                                           |
| ------------------------- | ------------------------------------------------------------------------------------------- |
| `DATABASE_URL`            | `${{Postgres.DATABASE_URL}}` (rede privada do Railway)                                      |
| `JWT_ACCESS_SECRET`       | aleatório, 32+ caracteres; trocá-lo só invalida os access tokens de 15 min                  |
| `APP_URL`, `CORS_ORIGINS` | endereço público, com `https://` e sem barra no fim                                         |
| `TRUST_PROXY`             | `true`                                                                                      |
| `API_PORT`, `PORT`        | `3000`                                                                                      |
| `RAILWAY_RUN_UID`         | `0` (o Railway monta o volume como root; sem isso as fotos não são gravadas)                |
| `MAIL_TRANSPORT`          | `none` até haver provedor; depois `resend`, com `RESEND_API_KEY` e `MAIL_FROM`              |
| `WHATSAPP_TRANSPORT`      | `none` (padrão) até haver conta na Meta; depois `cloud`, com as variáveis da seção WhatsApp |

`NODE_ENV`, `WEB_DIST_DIR` e `STORAGE_DIR` já vêm da imagem.

## E-mail

O Railway bloqueia SMTP nos planos Free, Trial e Hobby, por isso o envio usa a API HTTPS do Resend. Com `MAIL_TRANSPORT=none` o cadastro e o login funcionam, mas **recuperação de senha, confirmação e troca de e-mail não chegam ao usuário**, embora a tela diga que o e-mail foi enviado.

Para ligar: criar conta no Resend, verificar um domínio próprio, e definir no serviço `RESEND_API_KEY`, `MAIL_FROM` (endereço do domínio verificado) e `MAIL_TRANSPORT=resend`.

## WhatsApp (lembretes de vencimento)

Usa a API oficial do WhatsApp (Cloud API da Meta), que cobra por mensagem entregue. Para ligar:

1. No Meta for Developers, criar um app do tipo Empresa com o produto WhatsApp e cadastrar um número só para isso.
2. Criar e aprovar o modelo `lembrete_vencimento`, categoria Utilidade, idioma Português (BR), variáveis numéricas, com este corpo:

   > Olá, {{1}}! Lembrete de {{2}}: o valor de {{3}} vence em {{4}}. Referente a: {{5}}. Esta é uma mensagem automática.

   As variáveis são: pessoa, seu nome, valor, vencimento e descrição.

3. Gerar um token permanente (usuário do sistema) com permissão `whatsapp_business_messaging`.
4. Definir no serviço:

| Variável                                         | Valor                                                                  |
| ------------------------------------------------ | ---------------------------------------------------------------------- |
| `WHATSAPP_TRANSPORT`                             | `cloud`                                                                |
| `WHATSAPP_ACCESS_TOKEN`                          | o token do passo 3                                                     |
| `WHATSAPP_PHONE_NUMBER_ID`                       | identificador do número (não é o telefone)                             |
| `WHATSAPP_ALLOWED_EMAILS`                        | e-mails das contas do Opelaris que podem enviar, separados por vírgula |
| `WHATSAPP_REMINDER_DAYS`                         | opcional; dias de antecedência (padrão 3)                              |
| `WHATSAPP_TEMPLATE_NAME`, `WHATSAPP_API_VERSION` | opcionais; padrão `lembrete_vencimento` e `v23.0`                      |

A Meta exige que cada pessoa tenha concordado em receber as mensagens.

## Cuidados

Mudar a região ou reiniciar o banco derruba a conexão por cerca de um minuto. Se uma publicação do serviço rodar nesse intervalo, a migration falha: esperar o banco voltar e publicar de novo.

## Reverter

Republicar a versão anterior pelo painel do Railway. Migrations não são revertidas sozinhas: se a versão nova mudou o banco, avaliar `migrate.js down` antes.

## Testar a imagem localmente

```bash
docker build -t opelaris .
docker run --rm -p 3000:3000 -e DATABASE_URL=... -e JWT_ACCESS_SECRET=... -e MAIL_TRANSPORT=none opelaris
```
