# syntax=docker/dockerfile:1
FROM node:22-bookworm-slim AS base
WORKDIR /app
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates openssl \
    && rm -rf /var/lib/apt/lists/* \
    && chown node:node /app
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS dependencies
USER node
COPY --chown=node:node package.json package-lock.json ./
COPY --chown=node:node apps/farm/package.json apps/farm/package.json
COPY --chown=node:node apps/pos/package.json apps/pos/package.json
COPY --chown=node:node packages/auth/package.json packages/auth/package.json
COPY --chown=node:node packages/database/package.json packages/database/package.json
COPY --chown=node:node packages/pwa/package.json packages/pwa/package.json
COPY --chown=node:node packages/shared/package.json packages/shared/package.json
COPY --chown=node:node packages/ui/package.json packages/ui/package.json
COPY --chown=node:node packages/validation/package.json packages/validation/package.json
RUN npm ci --no-audit --no-fund

FROM dependencies AS source
COPY --chown=node:node . .
RUN npm run db:generate

FROM source AS migration
USER node
CMD ["sh", "docker/migrate.sh"]

FROM source AS build
ENV DOCKER_BUILD=1
ARG APP
RUN case "$APP" in farm|pos) ;; *) exit 1 ;; esac \
    && mkdir -p "apps/$APP/public" \
    && npm run build --workspace "@kindle-clover/$APP"

FROM base AS app
ARG APP
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0
COPY --from=build --chown=node:node /app/apps/${APP}/.next/standalone ./
COPY --from=build --chown=node:node /app/apps/${APP}/.next/static ./apps/${APP}/.next/static
COPY --from=build --chown=node:node /app/apps/${APP}/public ./apps/${APP}/public
WORKDIR /app/apps/${APP}
USER node
EXPOSE 3000
CMD ["node", "server.js"]
