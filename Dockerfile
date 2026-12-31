FROM node:22.23.5-bookworm-slim AS base
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
COPY packages/db/package.json packages/db/
COPY packages/shared/package.json packages/shared/

FROM base AS build
RUN npm ci
COPY . .
RUN npm run build

FROM base AS prod-deps
RUN npm ci --omit=dev -w @aeris/server -w @aeris/db -w @aeris/shared

FROM node:22.23.5-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY --from=prod-deps /app ./
COPY --from=build /app/packages/shared/dist packages/shared/dist
COPY --from=build /app/packages/db/dist packages/db/dist
COPY --from=build /app/packages/db/migrations packages/db/migrations
COPY --from=build /app/apps/server/dist apps/server/dist
COPY --from=build /app/apps/web/dist apps/web/dist
USER node
EXPOSE 3000
CMD ["node", "apps/server/dist/index.js"]

# Copias: las herramientas no dependen del código, para que un despliegue normal
# no las reinstale.
FROM node:22.23.5-bookworm-slim AS backup-tools
COPY scripts/backup/install-tools.sh /tmp/install-tools.sh
RUN sh /tmp/install-tools.sh && rm /tmp/install-tools.sh

FROM backup-tools AS backup
WORKDIR /app
ENV NODE_ENV=production
COPY --from=runtime /app ./
USER node
# Falla la construcción (y no la primera copia) si falta algo.
RUN pg_dump --version | grep -qE '\(PostgreSQL\) 18\.' \
 && pg_restore --version | grep -qE '\(PostgreSQL\) 18\.' \
 && rclone version > /dev/null \
 && age --version > /dev/null \
 && test -f apps/server/dist/backup/cli.js
CMD ["sleep", "infinity"]

# Pruebas: todo el árbol, curl, el navegador de Playwright y una copia de
# `runtime` para probar la aplicación y el seed tal como van en producción.
FROM build AS test
RUN apt-get update && apt-get install -y --no-install-recommends curl && rm -rf /var/lib/apt/lists/*
RUN npx playwright install --with-deps chromium
RUN sh scripts/backup/install-tools.sh
COPY --from=runtime /app /opt/runtime-app
ENV AERIS_RUNTIME_DIR=/opt/runtime-app
