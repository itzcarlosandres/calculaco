import { logger } from "@/lib/logger";

/**
 * Lecturas tolerantes a la fase de build.
 *
 * `next build` prerenderiza páginas que leen de PostgreSQL (catálogo, home,
 * sitemap…). En una imagen Docker no hay base de datos disponible, así que esas
 * lecturas fallarían y el build abortaría.
 *
 * Este helper devuelve un valor vacío **solo durante `next build`**; en runtime
 * los errores de base de datos se propagan (no se ocultan fallos reales). Las
 * páginas afectadas quedan con la cáscara vacía y se rellenan con el primer
 * render/ISR en producción (el entrypoint "calienta" las rutas al arrancar).
 */

export function isNextBuildPhase(): boolean {
  return process.env.NEXT_PHASE === "phase-production-build";
}

export async function buildSafeRead<T>(
  label: string,
  operation: () => Promise<T>,
  fallback: T,
): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (!isNextBuildPhase()) throw error;

    logger.warn(`Build sin base de datos: ${label} devuelve valor vacío`, {
      error: error instanceof Error ? error.message : String(error),
    });
    return fallback;
  }
}
