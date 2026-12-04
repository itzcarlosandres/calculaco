/**
 * Política de la biblioteca multimedia: tipos MIME admitidos, tamaño máximo y
 * nombres de archivo seguros.
 *
 * Allowlist explícita (nunca blocklist): si un tipo no está aquí, la subida se
 * rechaza antes de escribir en disco. Los tipos servibles por el Route Handler
 * son un subconjunto: imágenes y PDF.
 */

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_UPLOAD_LABEL = "10 MB";

/** MIME admitido → extensión canónica usada al guardar. */
export const UPLOAD_MIME_TYPES = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
  "image/gif": "gif",
  "application/pdf": "pdf",
} as const;

export type UploadMimeType = keyof typeof UPLOAD_MIME_TYPES;

/** MIME que se pueden entregar al navegador (imágenes + PDF). */
export const SERVABLE_MIME_TYPES: readonly string[] = Object.keys(
  UPLOAD_MIME_TYPES,
);

/** Motivo legible de la allowlist, para mensajes de error y textos de ayuda. */
export const UPLOAD_MIME_LABEL =
  "JPG, PNG, WebP, AVIF, GIF o PDF";

export function isAllowedUploadMime(mime: string | null | undefined): boolean {
  if (!mime) return false;
  return Object.prototype.hasOwnProperty.call(UPLOAD_MIME_TYPES, mime);
}

/** Extensión canónica (sin punto) para un MIME admitido. */
export function extensionForMime(mime: string): string | null {
  if (!isAllowedUploadMime(mime)) return null;
  return UPLOAD_MIME_TYPES[mime as UploadMimeType];
}

export function isServableMime(mime: string | null | undefined): boolean {
  if (!mime) return false;
  return SERVABLE_MIME_TYPES.includes(mime);
}

export function isImageMime(mime: string | null | undefined): boolean {
  return typeof mime === "string" && mime.startsWith("image/");
}

/** `true` si el tamaño está dentro del límite permitido. */
export function isWithinSizeLimit(bytes: number): boolean {
  return Number.isFinite(bytes) && bytes > 0 && bytes <= MAX_UPLOAD_BYTES;
}

/**
 * Limpia el nombre original para mostrarlo con seguridad en la UI:
 * sin rutas, sin caracteres de control, acotado a 160 caracteres.
 */
export function sanitizeOriginalName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? name;
  const cleaned = base
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/[<>:"|?*]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
  return (cleaned || "archivo").slice(0, 160);
}

/** Nombre de archivo físico: identificador aleatorio + extensión canónica. */
export function buildStoredFilename(id: string, extension: string): string {
  const safeId = id.replace(/[^a-z0-9]/gi, "").toLowerCase();
  const safeExtension = extension.replace(/[^a-z0-9]/gi, "").toLowerCase();
  return `${safeId}.${safeExtension}`;
}
