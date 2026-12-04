# syntax=docker/dockerfile:1
#
# CalculaCO — imagen de producción.
# Next.js 16 (output: "standalone", Turbopack) + pnpm + Prisma 6 + PostgreSQL 16.
#
# ADVERTENCIA: no construido localmente: Docker no está instalado en la máquina
# de desarrollo. Este archivo se validó por inspección y contra la configuración
# real del proyecto; la construcción y el arranque quedan pendientes de
# verificación en un host con Docker (ver docs/DEPLOYMENT.md, sección
# "No verificado en esta máquina (sin Docker)").
#
# Etapas:
#   base    → node:22-alpine + libc6-compat + usuario no root `nextjs`.
#   deps    → Corepack + `pnpm install --frozen-lockfile`.
#   builder → `prisma generate` + `next build`.
#   runner  → imagen final: solo artefactos standalone, sin código fuente ni
#             node_modules de desarrollo. Aplica migraciones y arranca server.js.
#   worker  → imagen con fuente y dependencias para `pnpm worker` (worker de IA).
#
# Datos sensibles: este Dockerfile NO copia `.env`, `storage/` ni credenciales.
# Las variables de entorno se inyectan en tiempo de ejecución.

ARG NODE_VERSION=22

# ---------------------------------------------------------------------------
# base
# ---------------------------------------------------------------------------
FROM node:${NODE_VERSION}-alpine AS base

# libc6-compat y openssl son necesarias para los motores de Prisma y para
# binarios glibc; sharp no requiere libvips del sistema (usa binarios precompilados).
RUN apk add --no-cache libc6-compat openssl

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
RUN pnpm install --frozen-lockfile

# ---------------------------------------------------------------------------
# builder — genera el cliente Prisma y compila Next.js
# ---------------------------------------------------------------------------
FROM deps AS builder

# Valores SOLO de build: permiten que `prisma generate` y la validación de
# lib/env.ts funcionen sin `.env`. En runtime se reemplazan por los reales.
ARG DATABASE_URL="postgresql://build:build@127.0.0.1:5432/calculaco_build?schema=public"
ARG AUTH_SECRET="build-only-placeholder-not-a-real-secret-0000000000"
ARG APP_ENCRYPTION_KEY="AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="
ARG NEXT_PUBLIC_SITE_URL="http://localhost:3200"

ENV DATABASE_URL="${DATABASE_URL}" \
    AUTH_SECRET="${AUTH_SECRET}" \
    APP_ENCRYPTION_KEY="${APP_ENCRYPTION_KEY}" \
    NEXT_PUBLIC_SITE_URL="${NEXT_PUBLIC_SITE_URL}"

# `public/` puede no existir en el repositorio; se garantiza para que el COPY
# del stage runner siempre encuentre el directorio.
RUN mkdir -p public storage/media storage/backups

COPY . .

RUN pnpm exec prisma generate
RUN pnpm exec next build

# Defensa en profundidad: aunque `.dockerignore` excluye `.env`, el standalone
# de Next copia los `.env` presentes al compilar. Se eliminan del artefacto.
RUN rm -f .next/standalone/.env .next/standalone/.env.*

# ---------------------------------------------------------------------------
# runner — imagen final de la aplicación
# ---------------------------------------------------------------------------
FROM base AS runner

ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    TZ=America/Bogota \
    HOME=/home/nextjs

LABEL org.opencontainers.image.title="CalculaCO" \
      org.opencontainers.image.description="Calculadoras laborales, financieras y tributarias para Colombia"

# Prisma CLI para `prisma migrate deploy` en el entrypoint. Se instala con npm
# (no forma parte del standalone de Next) y se fija a la versión exacta de
# `dependencies.prisma` o `devDependencies.prisma` del package.json del proyecto.
COPY package.json /tmp/calculaco-package.json
RUN PRISMA_VERSION="$(node -p "const p=require('/tmp/calculaco-package.json');(p.dependencies&&p.dependencies.prisma)||(p.devDependencies&&p.devDependencies.prisma)||''")" \
 && test -n "$PRISMA_VERSION" \
 && echo "Instalando Prisma CLI ${PRISMA_VERSION} para migraciones..." \
 && npm install --global --no-fund --no-audit --loglevel=error "prisma@${PRISMA_VERSION}" \
 && npm cache clean --force \
 && rm -f /tmp/calculaco-package.json

# Directorios persistentes (medios y respaldos). Docker hereda este dueño al
# inicializar los volúmenes nombrados.
RUN mkdir -p /app/storage/media /app/storage/backups \
 && chown -R nextjs:nodejs /app/storage

# Standalone: servidor mínimo + dependencias trazadas (incluye sharp).
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/public ./public
# Esquema y migraciones para `prisma migrate deploy`.
COPY --from=builder --chown=nextjs:nodejs /app/prisma ./prisma

COPY --chown=nextjs:nodejs scripts/docker-entrypoint.sh ./docker-entrypoint.sh
RUN chmod +x ./docker-entrypoint.sh \
 && chown -R nextjs:nodejs /app

USER nextjs

EXPOSE 3000

# /api/health es la ruta de salud de la aplicación (comprueba PostgreSQL y el
# latido del worker).
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health').then((r)=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

ENTRYPOINT ["/app/docker-entrypoint.sh"]
CMD ["node", "server.js"]

# ---------------------------------------------------------------------------
# worker — proceso del worker de IA (`pnpm worker` → tsx worker/index.ts)
# ---------------------------------------------------------------------------
# No se usa el stage runner porque `tsx` y los scripts no forman parte del
# standalone. Este stage conserva la fuente y node_modules completos.
FROM deps AS worker

# Cliente PostgreSQL para ejecutar respaldos/restauraciones desde el worker:
#   docker compose exec worker pnpm backup
RUN apk add --no-cache postgresql-client

ARG NEXT_PUBLIC_SITE_URL="http://localhost:3200"

ENV NODE_ENV=production \
    TZ=America/Bogota \
    HOME=/home/nextjs \
    NEXT_PUBLIC_SITE_URL="${NEXT_PUBLIC_SITE_URL}"

COPY . .

# `${DATABASE_URL}` solo existe durante el build: el runtime toma la base real
# del entorno del contenedor.
RUN DATABASE_URL="postgresql://build:build@127.0.0.1:5432/calculaco_build?schema=public" \
      pnpm exec prisma generate

RUN mkdir -p /app/storage/media /app/storage/backups \
 && chown -R nextjs:nodejs /app/storage /opt/corepack /home/nextjs

USER nextjs

CMD ["pnpm", "worker"]
