import path from "node:path";

/**
 * Rutas de la biblioteca multimedia.
 *
 * El almacenamiento vive en `MEDIA_ROOT` (por defecto `storage/media`, fuera de
 * `public/`) y solo se sirve a través de `/api/media/[...path]`. Toda ruta que
 * llega del navegador se valida aquí: sin `..`, sin rutas absolutas, sin
 * separadores de Windows y sin segmentos vacíos.
 */

export const MEDIA_URL_PREFIX = "/api/media";

/** Caracteres permitidos en un nombre de archivo servido. */
const SAFE_SEGMENT = /^[a-zA-Z0-9._-]+$/;

/**
 * `true` si la ruta relativa es segura:
 * - no vacía y con segmentos no vacíos,
 * - sin `..`, `.`, barras invertidas ni NUL,
 * - sin rutas absolutas (ni `/` inicial ni `C:`),
 * - cada segmento con caracteres de allowlist.
 */
export function isSafeRelativePath(relative: string): boolean {
  if (!relative || relative.length > 512) return false;
  if (relative.includes("\u0000") || relative.includes("\\")) return false;
  if (relative.startsWith("/") || /^[a-zA-Z]:/.test(relative)) return false;

  const segments = relative.split("/");
  if (segments.some((segment) => segment.length === 0)) return false;

  return segments.every(
    (segment) =>
      segment !== "." &&
      segment !== ".." &&
      SAFE_SEGMENT.test(segment) &&
      !segment.startsWith("."),
  );
}

/**
 * Resuelve `relative` dentro de `root` y comprueba que el resultado siga
 * dentro. Devuelve `null` cuando la ruta es insegura o se escapa del directorio.
 */
export function resolveInsideRoot(root: string, relative: string): string | null {
  if (!isSafeRelativePath(relative)) return null;

  const absoluteRoot = path.resolve(root);
  const candidate = path.resolve(absoluteRoot, relative);
  const withSeparator = absoluteRoot.endsWith(path.sep)
    ? absoluteRoot
    : `${absoluteRoot}${path.sep}`;

  if (candidate === absoluteRoot) return null;
  if (!candidate.startsWith(withSeparator)) return null;
  return candidate;
}

/** Compara dos rutas resueltas para saber si una está dentro de la otra. */
export function isInsideRoot(root: string, candidate: string): boolean {
  const absoluteRoot = path.resolve(root);
  const resolved = path.resolve(candidate);
  const withSeparator = absoluteRoot.endsWith(path.sep)
    ? absoluteRoot
    : `${absoluteRoot}${path.sep}`;
  return resolved === absoluteRoot || resolved.startsWith(withSeparator);
}

/** URL pública de un archivo de la biblioteca (con ancho opcional). */
export function mediaUrlFor(filename: string, width?: number | null): string {
  const clean = filename
    .split("/")
    .filter((segment) => segment !== "")
    .map(encodeURIComponent)
    .join("/");
  const base = `${MEDIA_URL_PREFIX}/${clean}`;
  return width ? `${base}?w=${width}` : base;
}

/** Carpeta de destino por año/mes (`2026/12`), estable y fácil de respaldar. */
export function mediaPartition(date: Date): string {
  const year = String(date.getUTCFullYear());
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${year}/${month}`;
}

/** Ruta relativa completa dentro de `MEDIA_ROOT`. */
export function mediaRelativePath(date: Date, storedFilename: string): string {
  return `${mediaPartition(date)}/${storedFilename}`;
}

/** Une los segmentos que llegan en `params.path` del Route Handler. */
export function relativeFromSegments(segments: readonly string[]): string {
  return segments.join("/");
}
