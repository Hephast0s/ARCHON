FROM node:22-bookworm-slim AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production
RUN apt-get update && apt-get install -y --no-install-recommends \
    bash python3 curl procps iproute2 util-linux postgresql-client ca-certificates \
    && rm -rf /var/lib/apt/lists/*
RUN groupadd -r archon && useradd -r -g archon -m archon
COPY --from=builder /app/package*.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/shared ./shared
COPY --from=builder /app/server.ts ./server.ts
COPY --from=builder /app/server ./server
COPY --from=builder /app/investigations ./investigations
COPY --from=builder /app/scripts ./scripts
RUN mkdir -p /app/data /tmp/archon-labs && chown -R archon:archon /app/data /tmp/archon-labs
USER archon
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD curl -fsS http://127.0.0.1:3000/api/health || exit 1
CMD ["npx", "tsx", "server.ts"]
