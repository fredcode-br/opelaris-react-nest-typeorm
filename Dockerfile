# Imagem única de produção: a API serve também o app web (mesma origem).
FROM node:24-slim AS base
WORKDIR /app
RUN npm install --global pnpm@12.29.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/config/package.json packages/config/
COPY packages/shared/package.json packages/shared/

FROM base AS build
RUN pnpm install --frozen-lockfile
COPY . .
# Os source maps da web ficam fora da imagem pública.
RUN pnpm build && find apps/web/dist -name '*.map' -delete

FROM base AS runtime
ENV NODE_ENV=production \
    WEB_DIST_DIR=/app/apps/web/dist \
    STORAGE_DIR=/data/uploads
RUN pnpm install --frozen-lockfile --prod --filter "@opelaris/api..." \
  && mkdir -p /data/uploads && chown -R node:node /data
COPY --from=build /app/packages/shared/dist packages/shared/dist
COPY --from=build /app/apps/api/dist apps/api/dist
COPY --from=build /app/apps/web/dist apps/web/dist
USER node
WORKDIR /app/apps/api
EXPOSE 3000
# Migrations: `node dist/database/migrate.js up` antes de cada publicação (docs/DEPLOY.md).
CMD ["node", "--enable-source-maps", "dist/main.js"]
