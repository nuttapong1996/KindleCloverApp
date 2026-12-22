#!/bin/sh
set -eu

: "${MIGRATOR_PASSWORD:?Set MIGRATOR_PASSWORD}"
: "${FARM_DB_PASSWORD:?Set FARM_DB_PASSWORD}"
: "${POS_DB_PASSWORD:?Set POS_DB_PASSWORD}"
: "${BACKUP_DB_PASSWORD:?Set BACKUP_DB_PASSWORD}"

psql --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" --set ON_ERROR_STOP=1 <<'SQL'
\getenv database_name POSTGRES_DB
\getenv migrator_password MIGRATOR_PASSWORD
\getenv farm_password FARM_DB_PASSWORD
\getenv pos_password POS_DB_PASSWORD
\getenv backup_password BACKUP_DB_PASSWORD
BEGIN;
CREATE ROLE kindle_migrator LOGIN PASSWORD :'migrator_password';
CREATE ROLE kindle_farm LOGIN PASSWORD :'farm_password';
CREATE ROLE kindle_pos LOGIN PASSWORD :'pos_password';
CREATE ROLE kindle_backup LOGIN PASSWORD :'backup_password';
ALTER DATABASE :"database_name" OWNER TO kindle_migrator;
REVOKE CONNECT, TEMPORARY ON DATABASE :"database_name" FROM PUBLIC;
GRANT CONNECT ON DATABASE :"database_name" TO kindle_migrator, kindle_farm, kindle_pos, kindle_backup;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
COMMIT;
SQL
