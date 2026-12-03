# ---------- base: full dependencies (also used by worker/seed) ----------
FROM node:20-alpine AS builder
RUN apk add --no-cache libc6-compat openssl
WORKDIR /app

ENV NEXT_TELEMETRY_DISABLED=1
# dummy URL only so `prisma generate` can parse the datasource at build time
ENV DATABASE_URL="postgresql://gvcrm:gvcrm@db:5432/gvcrm?schema=public"

COPY package.json package-lock.json* ./
RUN npm install --legacy-peer-deps --no-audit --no-fund

COPY . .

# production image uses PostgreSQL; local dev uses SQLite
ARG DATABASE_PROVIDER=postgresql
RUN node scripts/db-provider.mjs ${DATABASE_PROVIDER} && npx prisma generate && npm run build

# ---------- runner: minimal standalone server ----------
FROM node:20-alpine AS runner
RUN apk add --no-cache libc6-compat openssl curl
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

RUN addgroup -g 1001 -S nodejs && adduser -S nextjs -u 1001

COPY --from=builder /app/public ./public
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder /app/node_modules/@prisma ./node_modules/@prisma
COPY --from=builder /app/node_modules/sharp ./node_modules/sharp
COPY --from=builder /app/node_modules/@img ./node_modules/@img
COPY --from=builder /app/prisma ./prisma

RUN mkdir -p /app/storage/uploads /app/storage/backups && chown -R nextjs:nodejs /app/storage
USER nextjs

EXPOSE 3000
CMD ["node", "server.js"]
