#!/bin/sh
# CalculaCO — entrypoint de la imagen de producción.
#
# Se ejecuta como usuario `nextjs` (no root):
# 1. Aplica las migraciones pendientes con `prisma migrate deploy`.
# 2. Comprueba que el cliente Prisma generado sea resolvable (aviso si no).
# 3. Arranca el servidor standalone (`node server.js`).
#
# No copia `.env` ni secretos: todas las variables llegan del entorno del
# contenedor (docker-compose `env_file`/`environment`, systemd, EasyPanel, etc.).

set -eu

echo "[entrypoint] CalculaCO: aplicando migraciones de Prisma..."
if ! prisma migrate deploy; then
  echo "[entrypoint] ERROR: fallaron las migraciones. El servidor no arranca." >&2
  exit 1
fi

if node -e "require('@prisma/client')" >/dev/null 2>&1; then
  echo "[entrypoint] Cliente Prisma resuelto correctamente."
else
  echo "[entrypoint] AVISO: @prisma/client no se resolvió desde /app." >&2
  echo "[entrypoint] Revisa el trazado de archivos del build standalone." >&2
fi

echo "[entrypoint] Iniciando servidor en ${HOSTNAME:-0.0.0.0}:${PORT:-3000}..."
exec "$@"
