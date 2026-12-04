/**
 * Parámetros de servido de la biblioteca multimedia.
 *
 * El Route Handler `/api/media/[...path]` acepta `?w=<ancho>` para devolver una
 * versión redimensionada con `sharp`. Solo se admiten anchos de una allowlist
 * explícita: nunca se acepta un ancho arbitrario del cliente (evita generar
 * variantes sin límite y consumir CPU/disco).
 */

export const ALLOWED_MEDIA_WIDTHS = [320, 640, 960, 1280, 1920] as const;

export type MediaWidth = (typeof ALLOWED_MEDIA_WIDTHS)[number];

/** Tamaño máximo (px) de lado mayor aceptado para redimensionar. */
export const MAX_RESIZE_EDGE = 2400;

/**
 * Ancho solicitado válido, o `null` si no se pidió o no está en la allowlist.
 * Un valor inválido no rompe la respuesta: se sirve el original.
 */
export function parseWidthParam(raw: string | null | undefined): MediaWidth | null {
  if (!raw) return null;
  const numeric = Number(raw.trim());
  if (!Number.isInteger(numeric)) return null;
  return (ALLOWED_MEDIA_WIDTHS as readonly number[]).includes(numeric)
    ? (numeric as MediaWidth)
    : null;
}

/** `true` si el valor pedido existe pero no está permitido (para responder 400). */
export function isRejectedWidthParam(
  raw: string | null | undefined,
): boolean {
  if (!raw) return false;
  return parseWidthParam(raw) === null;
}

/**
 * Cache-Control de la respuesta. El nombre del archivo incluye un identificador
 * aleatorio y el contenido es inmutable, así que se puede cachear un año.
 */
export const IMMUTABLE_CACHE_CONTROL =
  "public, max-age=31536000, immutable";

/** `Content-Disposition` para PDF: se abre en el navegador, sin descargar. */
export function contentDispositionFor(mimeType: string, originalName: string): string {
  const isPdf = mimeType === "application/pdf";
  const safeName = originalName.replace(/["\\\r\n]/g, "").slice(0, 120);
  return `${isPdf ? "inline" : "inline"}; filename="${safeName}"`;
}
