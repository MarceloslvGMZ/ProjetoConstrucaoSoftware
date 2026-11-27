# API NestJS (@art-decor/api) — imagem para deploy no Railway
FROM node:22-bookworm-slim

WORKDIR /app

RUN corepack enable && corepack prepare pnpm@10.18.2 --activate

COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY apps/api/package.json ./apps/api/
COPY apps/web/package.json ./apps/web/

# Instala a API e dependências de workspace necessárias ao build
RUN pnpm install --frozen-lockfile --filter @art-decor/api...

COPY apps/api ./apps/api
RUN pnpm --filter @art-decor/api build

WORKDIR /app/apps/api

ENV NODE_ENV=production
# Railway injeta PORT; o Nest escuta process.env.PORT
EXPOSE 3000

CMD ["node", "dist/main.js"]
