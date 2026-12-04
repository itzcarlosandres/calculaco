import { siteConfig } from "@/lib/site";

/**
 * Utilidades de URL para SEO.
 *
 * Reglas:
 * - El sitio es de una sola región (`es-CO`) y no maneja locales en la ruta.
 * - Las rutas canónicas se construyen **siempre** como absolutas a partir de
 *   `NEXT_PUBLIC_SITE_URL` (`siteConfig.url`). Nunca se inventa un dominio.
 * - La normalización descarta query string y hash, colapsa barras duplicadas y
 *   quita la barra final (excepto en la raíz). Es la misma clave que usan el
 *   sitemap, las redirecciones y el canonical, para que no existan dos
 *   representaciones de la misma página.
 */

/** Origen del sitio sin barra final (con fallback de desarrollo documentado). */
export function getSiteUrl(): string {
  return siteConfig.url.replace(/\/+$/, "");
}

/**
 * Resuelve un `path` interno contra un origen ya normalizado.
 * Si `path` es `/`, devuelve el origen con barra final (`https://sitio/`).
 */
export function joinSiteUrl(baseUrl: string, path: string): string {
  const base = baseUrl.replace(/\/+$/, "");
  const normalized = normalizePathname(path);
  return normalized === "/" ? `${base}/` : `${base}${normalized}`;
}

/** URL absoluta canónica a partir de una ruta interna o de una URL absoluta. */
export function absoluteUrl(path: string): string {
  const value = (path ?? "").trim();
  if (!value) return `${getSiteUrl()}/`;

  if (/^[a-z][a-z0-9+.-]*:/i.test(value)) {
    try {
      return new URL(value).toString();
    } catch {
      return `${getSiteUrl()}/`;
    }
  }

  return joinSiteUrl(getSiteUrl(), value);
}

/**
 * Normaliza una ruta interna:
 * - si recibe una URL absoluta, conserva solo el `pathname`;
 * - elimina query string y hash;
 * - colapsa barras repetidas y garantiza una barra inicial;
 * - elimina la barra final salvo en la raíz.
 *
 * No decodifica ni cambia mayúsculas: las rutas de Next.js son sensibles a
 * mayúsculas y decodificar `%2F` podría abrir rutas ambiguas.
 */
export function normalizePathname(input: string): string {
  const raw = (input ?? "").trim();
  if (!raw) return "/";

  let pathname = raw;
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(pathname)) {
    try {
      pathname = new URL(pathname).pathname;
    } catch {
      return "/";
    }
  }

  const withoutQuery = pathname.split(/[?#]/, 1)[0] ?? "/";
  const collapsed = withoutQuery.replace(/\/{2,}/g, "/");
  const leading = collapsed.startsWith("/") ? collapsed : `/${collapsed}`;

  if (leading === "/") return "/";
  const trimmed = leading.replace(/\/+$/, "");
  return trimmed === "" ? "/" : trimmed;
}

/**
 * Rutas que nunca deben aparecer en el sitemap ni recibir redirecciones
 * administrables: panel, API, autenticación, búsqueda interna y metadata.
 *
 * `robots.txt` bloquea además `/admin`, `/api`, `/buscar`, `/login` y
 * `/recuperar-contrasena` (ver `lib/seo/robots.ts`).
 */
const EXCLUDED_PREFIXES = [
  "/admin",
  "/api",
  "/login",
  "/recuperar-contrasena",
  "/restablecer-contrasena",
  "/buscar",
  "/_next",
  "/storage",
] as const;

const EXCLUDED_FILES = new Set([
  "/ads.txt",
  "/robots.txt",
  "/sitemap.xml",
  "/favicon.ico",
]);

export function isExcludedPath(path: string): boolean {
  const normalized = normalizePathname(path);
  if (normalized === "/") return false;
  if (EXCLUDED_FILES.has(normalized)) return true;
  return EXCLUDED_PREFIXES.some(
    (prefix) => normalized === prefix || normalized.startsWith(`${prefix}/`),
  );
}
