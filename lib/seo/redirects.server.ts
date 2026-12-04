import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";

import {
  createRedirectStore,
  resolveRedirectFromStore,
  type RedirectResolution,
} from "./redirects";

/**
 * Lectura en servidor de las redirecciones activas.
 *
 * Se usa desde `proxy.ts` (runtime Node.js en Next 16). La caché vive en el
 * proceso con TTL corto (60 s): es el mecanismo recomendado para Proxy, donde
 * `unstable_cache`/`fetch` con `revalidate` no aplican. Un cambio hecho en el
 * panel se propaga en menos de un minuto sin reiniciar.
 *
 * Si la base de datos falla o tarda más de 750 ms, el proxy continúa sin
 * redirecciones (y sigue sirviendo la última lectura buena, si existe).
 */

const REDIRECT_READ_TIMEOUT_MS = 750;
const REDIRECT_CACHE_TTL_MS = 60_000;
const REDIRECT_FAILURE_TTL_MS = 15_000;
const MAX_REDIRECT_ROWS = 2_000;

const store = createRedirectStore(
  () =>
    prisma.redirect.findMany({
      where: { isActive: true },
      orderBy: { updatedAt: "desc" },
      take: MAX_REDIRECT_ROWS,
      select: { fromPath: true, toPath: true, type: true },
    }),
  {
    ttlMs: REDIRECT_CACHE_TTL_MS,
    failureTtlMs: REDIRECT_FAILURE_TTL_MS,
    timeoutMs: REDIRECT_READ_TIMEOUT_MS,
    onError(error) {
      logger.warn("No se pudieron leer las redirecciones; se continúa sin ellas", {
        error: error instanceof Error ? error.message : String(error),
      });
    },
  },
);

/** Devuelve la redirección aplicable a `pathname`, o `null` si no hay. */
export async function findRedirectForPath(
  pathname: string,
): Promise<RedirectResolution | null> {
  return resolveRedirectFromStore(store, pathname);
}

/** Invalida la caché en memoria (el panel puede llamarlo tras editar). */
export function invalidateRedirectCache(): void {
  store.invalidate();
}
