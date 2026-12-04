import { getSetting } from "@/repositories/settings.repository";

/**
 * Lectura de `seo.robotsDisallow` (SiteSetting).
 *
 * El valor se guarda como JSON: arreglo de rutas o texto con saltos de línea.
 * Cualquier valor inválido se descarta en `sanitizeDisallowList`; si la lectura
 * falla, se devuelve una lista vacía y `buildRobotsConfig` aplica igualmente
 * las rutas obligatorias.
 */
export async function getConfiguredRobotsDisallow(): Promise<unknown> {
  return getSetting<unknown>("seo.robotsDisallow", []);
}

export const DEFAULT_ROBOTS_DISALLOW = [
  "/admin",
  "/api",
  "/buscar",
  "/login",
  "/recuperar-contrasena",
] as const;
