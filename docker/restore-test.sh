#!/bin/sh
set -eu

if [ "$#" -ne 1 ]; then
  echo "Usage: restore-test <backup filename>" >&2
  exit 1
fi
case "$1" in
  kindle-clover-*.dump) ;;
  *) echo "Invalid backup filename" >&2; exit 1 ;;
esac
case "$1" in */*) echo "Backup filename cannot contain directories" >&2; exit 1 ;; esac
if [ "${PGHOST:-}" != "restore-db" ] || [ "${PGDATABASE:-}" != "kindle_restore_test" ]; then
  echo "Restore destination must be the isolated restore-test database" >&2
  exit 1
fi
directory=${BACKUP_DIRECTORY:-/backups}
archive="$directory/$1"
[ -f "$archive" ] || { echo "Backup archive not found" >&2; exit 1; }
existing=$(psql -X -v ON_ERROR_STOP=1 -Atc "SELECT count(*) FROM information_schema.schemata WHERE schema_name IN ('shared','farm','pos')")
[ "$existing" = 0 ] || { echo "Restore-test database is not empty" >&2; exit 1; }
pg_restore --exit-on-error --single-transaction --no-owner --no-privileges --dbname="$PGDATABASE" "$archive"
psql -X -v ON_ERROR_STOP=1 -c "SELECT table_schema, count(*) AS tables FROM information_schema.tables WHERE table_schema IN ('shared','farm','pos') AND table_type = 'BASE TABLE' GROUP BY table_schema ORDER BY table_schema;"
psql -X -v ON_ERROR_STOP=1 -c 'SELECT count(*) AS completed_migrations FROM public._prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL;'
psql -X -v ON_ERROR_STOP=1 <<'SQL'
DO $$
BEGIN
  IF to_regclass('shared.users') IS NULL OR to_regclass('farm.cycles') IS NULL
      OR to_regclass('pos.sales') IS NULL THEN
    RAISE EXCEPTION 'Required business tables are missing';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public._prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL) THEN
    RAISE EXCEPTION 'No completed migrations in restored database';
  END IF;
END;
$$;
SQL
echo "Restore test completed."
