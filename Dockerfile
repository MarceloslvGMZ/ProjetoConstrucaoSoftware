# API NestJS — opcional. Preferir Nixpacks (railway.toml) no Railway.
# Se usar Docker: Root Directory do serviço = raiz do monorepo (não "apps/api").
FROM node:22-bookworm-slim

WORKDIR /app

RUN corepack enable && corepack prepare pnpm@10.18.2 --activate

COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY apps/api/package.json ./apps/api/package.json
COPY apps/web/package.json ./apps/web/package.json

RUN pnpm install --frozen-lockfile --filter @art-decor/api...

COPY apps/api/ ./apps/api/

RUN pnpm --filter @art-decor/api build

WORKDIR /app/apps/api

ENV NODE_ENV=production
EXPOSE 3000

CMD ["node", "dist/main.js"]
