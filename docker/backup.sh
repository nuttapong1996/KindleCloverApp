#!/bin/sh
set -eu
umask 077

: "${PGHOST:?Set backup database host}"
: "${PGDATABASE:?Set backup database name}"
: "${PGUSER:?Set backup database user}"
: "${PGPASSWORD:?Set backup database password}"

directory=${BACKUP_DIRECTORY:-/backups}
stamp=$(date -u +%Y%m%dT%H%M%SZ)
temporary=$(mktemp "$directory/.kindle-clover-${stamp}-XXXXXX")
trap 'rm -f "$temporary"' EXIT
trap 'exit 1' HUP INT TERM
name="${temporary##*/}"
archive="$directory/${name#.}.dump"
pg_dump --format=custom --no-owner --no-privileges --file="$temporary"
pg_restore --list "$temporary" >/dev/null
mv "$temporary" "$archive"
printf 'Backup created: %s\n' "${archive##*/}"
