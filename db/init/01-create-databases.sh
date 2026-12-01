#!/bin/sh
set -eu

psql --set ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
  --set bookshelf_db="$BOOKSHELF_DB_NAME" \
  --set bookshelf_user="$BOOKSHELF_DB_USER" \
  --set bookshelf_password="$BOOKSHELF_DB_PASSWORD" \
  --set keycloak_db="$KEYCLOAK_DB_NAME" \
  --set keycloak_user="$KEYCLOAK_DB_USER" \
  --set keycloak_password="$KEYCLOAK_DB_PASSWORD" <<'SQL'
SELECT format('CREATE ROLE %I LOGIN PASSWORD %L', :'bookshelf_user', :'bookshelf_password')
WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = :'bookshelf_user') \gexec

SELECT format('CREATE DATABASE %I OWNER %I', :'bookshelf_db', :'bookshelf_user')
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = :'bookshelf_db') \gexec

SELECT format('CREATE ROLE %I LOGIN PASSWORD %L', :'keycloak_user', :'keycloak_password')
WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = :'keycloak_user') \gexec

SELECT format('CREATE DATABASE %I OWNER %I', :'keycloak_db', :'keycloak_user')
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = :'keycloak_db') \gexec
SQL
