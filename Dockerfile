# syntax=docker/dockerfile:1
FROM node:24.22.3-bookworm-slim@sha256:873f586f3794f52281bd039bf02c048a0be08fde619338f9941bad1eb6b34530 AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*

FROM base AS build
RUN npm install --global pnpm@11.25.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml prisma.config.ts ./
COPY prisma ./prisma
COPY src/server/validation/database.ts ./src/server/validation/database.ts
RUN --mount=type=cache,target=/app/.pnpm-store pnpm install --frozen-lockfile
COPY . .

FROM build AS db-tools
USER node
CMD ["pnpm", "db:migrate"]

FROM build AS bundle
RUN pnpm build:production

FROM base AS runtime
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0
COPY --from=bundle --chown=node:node /app/.next/standalone ./.next/standalone
COPY --from=bundle /app/src/server/validation/production-auth.mjs ./src/server/validation/production-auth.mjs
COPY --from=bundle /app/scripts/start-production.mjs ./scripts/start-production.mjs
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 CMD ["node","-e","fetch('http://127.0.0.1:'+process.env.PORT+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
CMD ["node","scripts/start-production.mjs"]
