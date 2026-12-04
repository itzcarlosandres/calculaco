/**
 * Validación de rutas de redirección.
 *
 * Reglas del panel:
 * - `fromPath` debe empezar por `/`, sin dominio, sin esquema, sin `//`, sin
 *   espacios y sin `?`/`#` (una redirección puede añadir query en `toPath`).
 * - `toPath` debe ser una ruta interna (`/blog`, `/calculadoras/laboral`). No se
 *   admiten destinos externos: las redirecciones del sitio no son un open
 *   redirect.
 *
 * Módulo puro: lo usan el formulario (cliente) y la Server Action (servidor).
 */

export const MAX_PATH_LENGTH = 512;

/** `true` si el texto parece una URL absoluta (`https://…`, `//host`, `mailto:`). */
export function isExternalUrl(value: string): boolean {
  const trimmed = value.trim();
  return (
    /^[a-z][a-z0-9+.-]*:/i.test(trimmed) ||
    trimmed.startsWith("//")
  );
}

/** `true` si la ruta contiene caracteres inseguros (espacios, control, `<>"`). */
function hasUnsafeCharacters(value: string): boolean {
  return /[\u0000-\u001f\u007f\s<>"'`\\]/.test(value);
}

/**
 * `true` si la ruta es interna y comenzaría con `/`:
 * `/`, `/blog`, `/calculadoras/laboral`, `/blog?page=2`.
 */
export function isInternalPath(value: string, options: { allowQuery?: boolean } = {}): boolean {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > MAX_PATH_LENGTH) return false;
  if (!trimmed.startsWith("/")) return false;
  if (trimmed.startsWith("//")) return false;
  if (isExternalUrl(trimmed)) return false;
  if (hasUnsafeCharacters(trimmed)) return false;
  if (trimmed.includes("\\") || trimmed.includes("..")) return false;
  if (trimmed.includes("#")) return false;
  if (!options.allowQuery && trimmed.includes("?")) return false;
  return true;
}

/**
 * Normaliza `fromPath`: recorta, exige `/` inicial, quita la barra final (salvo
 * la raíz) y colapsa barras repetidas. Devuelve `null` si es inválida.
 */
export function normalizeRedirectFrom(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (!trimmed.startsWith("/")) return null;
  if (isExternalUrl(trimmed)) return null;
  if (hasUnsafeCharacters(trimmed)) return null;
  if (trimmed.includes("?") || trimmed.includes("#") || trimmed.includes("\\")) return null;

  const collapsed = trimmed.replace(/\/{2,}/g, "/");
  const withoutTrailing = collapsed.replace(/\/+$/g, "");
  const result = withoutTrailing === "" ? "/" : withoutTrailing;
  return isInternalPath(result) ? result : null;
}

/**
 * Normaliza `toPath`: exige ruta interna, permite query (`/blog?page=2`) pero
 * nunca un destino externo.
 */
export function normalizeRedirectTo(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (isExternalUrl(trimmed)) return null;
  if (hasUnsafeCharacters(trimmed)) return null;
  if (trimmed.includes("\\") || trimmed.includes("#")) return null;
  if (trimmed.includes("..")) return null;
  const collapsed = trimmed.replace(/\/{2,}/g, "/");
  return isInternalPath(collapsed, { allowQuery: true }) ? collapsed : null;
}

/** `true` si `from` y `to` apuntan al mismo lugar (redirección inútil). */
export function isSelfRedirect(fromPath: string, toPath: string): boolean {
  return fromPath === toPath || `${fromPath}/` === toPath;
}

export const FROM_PATH_MESSAGE =
  "La ruta de origen debe empezar por «/», sin dominio ni espacios (por ejemplo /calculadoras/vieja).";
export const TO_PATH_MESSAGE =
  "El destino debe ser una ruta interna que empiece por «/» (este sitio no redirige a dominios externos).";
