#!/bin/sh
set -eu
npm run db:migrate
if [ "${GRANT_RUNTIME_ROLES:-false}" = "true" ]; then
  node packages/database/scripts/grant-runtime.mjs
fi
