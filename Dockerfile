# syntax=docker/dockerfile:1
#
# CalculaCO — imagen de producción.
# Next.js 16 (output: "standalone", Turbopack) + pnpm + Prisma 6 + PostgreSQL 16.
#
# Pensada para Dokploy (build type: Dockerfile) y también para Docker Compose.
#
#   Etapas (el ORDEN importa: la última es la imagen por defecto):
#     base    → node:22-alpine + libc6-compat/openssl + usuario no root `nextjs`.
#     deps    → Corepack + `pnpm install --frozen-lockfile`.
#     builder → `prisma generate` + `next build`.
#     worker  → imagen con fuente, dependencias, psql y Python para el worker de
#               IA, respaldos y actualización de indicadores.
#     runner  → IMAGEN POR DEFECTO: standalone sin código fuente; aplica
#               migraciones, revalida y arranca server.js.
#
# El build NO requiere base de datos: las lecturas usan `buildSafeRead` y
# devuelven valores vacíos durante `next build`. Al arrancar, el entrypoint
# aplica migraciones y llama a `/api/revalidate` para regenerar el contenido real
# (ver docs/DOKPLOY.md).
#
# Seguridad: este Dockerfile no copia `.env`, `storage/` ni credenciales. Las
# variables se inyectan en runtime.

ARG NODE_VERSION=22

# ---------------------------------------------------------------------------
# base
# ---------------------------------------------------------------------------
FROM node:${NODE_VERSION}-alpine AS base

# libc6-compat y openssl: motores de Prisma y binarios glibc.
# tini: PID 1 correcto para señales y procesos hijos (worker).
RUN apk add --no-cache libc6-compat openssl tini

WORKDIR /app

ENV NEXT_TELEMETRY_DISABLED=1 \
    COREPACK_HOME=/opt/corepack \
    COREPACK_ENABLE_DOWNLOAD_PROMPT=0

RUN addgroup -S -g 1001 nodejs \
 && adduser -S -D -H -u 1001 -G nodejs -h /home/nextjs -s /sbin/nologin nextjs \
 && mkdir -p /opt/corepack /home/nextjs \
 && chown -R nextjs:nodejs /opt/corepack /home/nextjs

# ---------------------------------------------------------------------------
# deps — dependencias exactas del lockfile
# ---------------------------------------------------------------------------
FROM base AS deps

RUN corepack enable \
 && corepack prepare pnpm@11.13.0 --activate

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# NODE_ENV=development garantiza instalar también devDependencies aunque el
# builder de Dokploy/CI exporte NODE_ENV=production: `next build` necesita
# TypeScript, Tailwind y las herramientas de compilación.
RUN NODE_ENV=development pnpm install --frozen-lockfile

# ---------------------------------------------------------------------------
# builder — cliente Prisma + compilación de Next
# ---------------------------------------------------------------------------
FROM deps AS builder

# Valores SOLO de build. La base de datos no se usa: `buildSafeRead` tolera la
# ausencia de PostgreSQL durante el prerender.
ARG DATABASE_URL="postgresql://build:build@127.0.0.1:5432/calculaco_build?schema=public"
ARG AUTH_SECRET="build-only-placeholder-not-a-real-secret-0000000000"
ARG APP_ENCRYPTION_KEY="AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="
# NEXT_PUBLIC_* se incrusta en el bundle: debe ser la URL pública real.
ARG NEXT_PUBLIC_SITE_URL="http://localhost:3200"

ENV DATABASE_URL="${DATABASE_URL}" \
    AUTH_SECRET="${AUTH_SECRET}" \
    APP_ENCRYPTION_KEY="${APP_ENCRYPTION_KEY}" \
    NEXT_PUBLIC_SITE_URL="${NEXT_PUBLIC_SITE_URL}" \
    NEXT_TELEMETRY_DISABLED=1

RUN mkdir -p public storage/media storage/backups

COPY . .

RUN pnpm exec prisma generate
RUN pnpm exec next build

# Defensa en profundidad: el standalone copia los `.env` presentes al compilar.
RUN rm -f .next/standalone/.env .next/standalone/.env.*

# ---------------------------------------------------------------------------
# worker — worker de IA, respaldos y actualización de indicadores
# ---------------------------------------------------------------------------
# No usa el standalone: necesita `tsx`, los scripts y las dependencias completas.
# Incluye psql para respaldos/restauraciones y Python+openpyxl para el IPC del
# DANE (`pnpm indicators:update`).
FROM deps AS worker

RUN apk add --no-cache postgresql-client python3 py3-openpyxl

ARG NEXT_PUBLIC_SITE_URL="http://localhost:3200"

ENV NODE_ENV=production \
    TZ=America/Bogota \
    HOME=/home/nextjs \
    NEXT_PUBLIC_SITE_URL="${NEXT_PUBLIC_SITE_URL}" \
    PYTHON_BIN=python3 \
    NEXT_TELEMETRY_DISABLED=1

COPY . .

ARG DATABASE_URL="postgresql://build:build@127.0.0.1:5432/calculaco_build?schema=public"
RUN DATABASE_URL="${DATABASE_URL}" pnpm exec prisma generate

RUN mkdir -p /app/storage/media /app/storage/backups \
 && chown -R nextjs:nodejs /app /opt/corepack /home/nextjs

USER nextjs

# Migra (idempotente) y arranca el worker. En Dokploy se despliega como segunda
# aplicación con la etapa `worker` y sin dominio.
CMD ["sh", "-c", "pnpm exec prisma migrate deploy && exec pnpm worker"]

# ---------------------------------------------------------------------------
# runner — IMAGEN POR DEFECTO (Dokploy construye esta etapa si no se indica otra)
# ---------------------------------------------------------------------------
FROM base AS runner

ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    TZ=America/Bogota \
    HOME=/home/nextjs \
    MEDIA_ROOT=/app/storage/media \
    BACKUP_ROOT=/app/storage/backups \
    NEXT_TELEMETRY_DISABLED=1

LABEL org.opencontainers.image.title="CalculaCO" \
      org.opencontainers.image.description="Calculadoras laborales, financieras y tributarias para Colombia" \
      org.opencontainers.image.url="https://calculaco.co" \
      org.opencontainers.image.licenses="Proprietary"

# Prisma CLI para `prisma migrate deploy` (no forma parte del standalone).
COPY package.json /tmp/calculaco-package.json
RUN PRISMA_VERSION="$(node -p "const p=require('/tmp/calculaco-package.json');(p.dependencies&&p.dependencies.prisma)||(p.devDependencies&&p.devDependencies.prisma)||''")" \
 && test -n "$PRISMA_VERSION" \
 && echo "Instalando Prisma CLI ${PRISMA_VERSION} para migraciones..." \
 && npm install --global --no-fund --no-audit --loglevel=error "prisma@${PRISMA_VERSION}" \
 && npm cache clean --force \
 && rm -f /tmp/calculaco-package.json

# Directorios persistentes: medios, respaldos y caché ISR de Next.
RUN mkdir -p /app/storage/media /app/storage/backups /app/.next/cache \
 && chown -R nextjs:nodejs /app/storage /app/.next

# Standalone: servidor mínimo + dependencias trazadas (incluye sharp).
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/prisma ./prisma
COPY --chown=nextjs:nodejs scripts/docker-entrypoint.sh ./docker-entrypoint.sh

RUN chmod +x ./docker-entrypoint.sh \
 && chown -R nextjs:nodejs /app

USER nextjs

EXPOSE 3000

# /api/health comprueba PostgreSQL y el latido del worker.
HEALTHCHECK --interval=30s --timeout=5s --start-period=90s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health').then((r)=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

ENTRYPOINT ["/sbin/tini", "--", "/app/docker-entrypoint.sh"]
CMD ["node", "server.js"]
