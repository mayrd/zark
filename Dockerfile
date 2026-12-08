# syntax=docker/dockerfile:1

FROM node:22-bookworm-slim AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN npm install -g pnpm@12

# --- Build Stage ---
FROM base AS builder
WORKDIR /app

# Needed only if native addons (better-sqlite3) fall back from prebuild to source build
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*

COPY package.json pnpm-workspace.yaml tsconfig.base.json ./
COPY pnpm-lock.yaml* ./
COPY packages/shared/package.json ./packages/shared/
COPY apps/server/package.json ./apps/server/
COPY apps/web/package.json ./apps/web/

RUN pnpm install

COPY packages ./packages
COPY apps ./apps

RUN pnpm build

# Prepare lean production deployment bundle for @zark/server
RUN pnpm --filter @zark/server deploy --prod --legacy /prod/server \
  && cp -r /app/apps/server/dist /prod/server/dist \
  && mkdir -p /prod/server/public \
  && cp -r /app/apps/web/dist/* /prod/server/public/

# --- Production Runtime Stage ---
FROM node:22-bookworm-slim AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000
ENV DATA_DIR=/data
ENV STATIC_DIR=/app/public

# wget for container healthcheck
RUN apt-get update && apt-get install -y --no-install-recommends wget && rm -rf /var/lib/apt/lists/*

# Ensure persistent /data directory is owned by non-root `node` user
RUN mkdir -p /data/packs && chown -R node:node /app /data

COPY --from=builder --chown=node:node /prod/server /app

USER node

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://127.0.0.1:3000/api/health || exit 1

CMD ["node", "dist/index.js"]
