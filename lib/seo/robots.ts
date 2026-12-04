import type { MetadataRoute } from "next";

/**
 * Construcción pura de `robots.txt`.
 *
 * - En producción se bloquean siempre panel, API, autenticación y búsqueda
 *   interna; la lista configurable (`SiteSetting` → `seo.robotsDisallow`) se
 *   suma como rutas adicionales.
 * - En entornos distintos de producción se **desindexa todo** (`Disallow: /`):
 *   es la opción segura para que un staging o un túnel público no compita con
 *   el sitio real en los buscadores. No se publica `Sitemap` en ese modo.
 * - El sitemap se declara con URL absoluta derivada de `NEXT_PUBLIC_SITE_URL`.
 */

export const REQUIRED_ROBOTS_DISALLOW = [
  "/admin",
  "/api",
  "/buscar",
  "/login",
  "/recuperar-contrasena",
  // Refuerzo: los enlaces de restablecimiento llevan token en la ruta.
  "/restablecer-contrasena",
] as const;

export type RobotsBuildInput = {
  /** Origen absoluto sin barra final. */
  baseUrl: string;
  isProduction: boolean;
  /** Rutas adicionales leídas de `seo.robotsDisallow` (puede venir sucio). */
  configuredDisallow?: unknown;
};

function sanitizeRule(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || !trimmed.startsWith("/")) return null;
  // `//host` es protocol-relative: no es una ruta del sitio y permitiría
  // declarar reglas fuera de dominio.
  if (trimmed.startsWith("//")) return null;
  if (trimmed.length > 200) return null;
  // Sin espacios ni caracteres de control; las comodines `*` y `$` se aceptan.
  if (/[\s#\u0000-\u001f\u007f]/.test(trimmed)) return null;
  // La raíz como "ruta adicional" desindexaría todo el sitio: se ignora.
  if (trimmed === "/") return null;
  return trimmed.replace(/\/{2,}/g, "/");
}

/**
 * Normaliza la configuración administrable: acepta un arreglo de strings o un
 * texto separado por saltos de línea/comas. Descarta entradas inválidas,
 * externas o que intenten desindexar todo el sitio.
 */
export function sanitizeDisallowList(value: unknown): string[] {
  const rawValues: unknown[] = Array.isArray(value)
    ? value
    : typeof value === "string"
      ? value.split(/[\r\n,]+/)
      : [];

  const result: string[] = [];
  for (const raw of rawValues) {
    const rule = sanitizeRule(raw);
    if (!rule) continue;
    if (result.includes(rule)) continue;
    result.push(rule);
    if (result.length >= 100) break;
  }
  return result;
}

export function buildRobotsConfig(input: RobotsBuildInput): MetadataRoute.Robots {
  const baseUrl = input.baseUrl.replace(/\/+$/, "");

  if (!input.isProduction) {
    return {
      rules: {
        userAgent: "*",
        disallow: "/",
      },
    };
  }

  const disallow: string[] = [...REQUIRED_ROBOTS_DISALLOW];
  for (const rule of sanitizeDisallowList(input.configuredDisallow)) {
    if (!disallow.includes(rule)) disallow.push(rule);
  }

  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow,
    },
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
