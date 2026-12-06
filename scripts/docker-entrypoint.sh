#!/bin/sh
# CalculaCO — entrypoint de la imagen de producción (etapa `runner`).
#
# Orden:
#  1. Aplica migraciones pendientes (`prisma migrate deploy`). Si fallan, no arranca.
#  2. Comprueba que el cliente Prisma generado se resuelva.
#  3. En segundo plano (no bloquea): espera a que /api/health responda, pide
#     `/api/revalidate` (el build se hizo sin base de datos y las páginas están
#     vacías) y "calienta" las rutas públicas para dejar contenido real en ISR.
#  4. Arranca el servidor standalone (`node server.js`).
#
# Variables relevantes:
#   REVALIDATE_SECRET  secreto compartido con /api/revalidate (si falta, se omite).
#   SKIP_REVALIDATE=1  desactiva la revalidación automática al arrancar.
#   PORT               puerto interno (3000 por defecto).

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

if [ -n "${REVALIDATE_SECRET:-}" ] && [ "${SKIP_REVALIDATE:-false}" != "true" ]; then
  (
    attempt=0
    while [ "$attempt" -lt 30 ]; do
      if node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health').then((r)=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"; then
        break
      fi
      attempt=$((attempt + 1))
      sleep 2
    done

    node -e "
      const base = 'http://127.0.0.1:' + (process.env.PORT || 3000);
      fetch(base + '/api/revalidate', {
        method: 'POST',
        headers: { authorization: 'Bearer ' + process.env.REVALIDATE_SECRET },
      })
        .then((r) => console.log('[entrypoint] revalidate:', r.status))
        .catch((error) => console.log('[entrypoint] revalidate falló:', error.message));
    " || true

    node -e "
      const base = 'http://127.0.0.1:' + (process.env.PORT || 3000);
      const paths = ['/', '/calculadoras', '/valores-legales', '/blog', '/sitemap.xml'];
      (async () => {
        for (const path of paths) {
          try {
            await fetch(base + path, { headers: { 'x-warmup': '1' } });
          } catch {}
        }
        console.log('[entrypoint] rutas públicas precalentadas');
      })();
    " || true
  ) &
else
  echo "[entrypoint] Revalidación automática omitida (REVALIDATE_SECRET vacío o SKIP_REVALIDATE=1)."
fi

echo "[entrypoint] Iniciando servidor en ${HOSTNAME:-0.0.0.0}:${PORT:-3000}..."
exec "$@"
