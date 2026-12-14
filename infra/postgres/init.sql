-- Prepara o PostgreSQL LOCAL de desenvolvimento do Opelaris.
-- Senha apenas para desenvolvimento; em produção use credenciais geradas e guardadas em segredo.
--
-- PostgreSQL nativo (Windows), executar como superusuário "postgres":
--   psql -U postgres -f infra/postgres/init.sql
-- Docker Compose: executado automaticamente na primeira inicialização do volume.

CREATE ROLE opelaris WITH LOGIN PASSWORD 'opelaris_dev';
CREATE DATABASE opelaris OWNER opelaris ENCODING 'UTF8' TEMPLATE template0;
CREATE DATABASE opelaris_test OWNER opelaris ENCODING 'UTF8' TEMPLATE template0;
