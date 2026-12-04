/**
 * Utilidades de slug para el CMS editorial.
 *
 * Un slug solo admite minúsculas ASCII, dígitos y guiones simples: sin acentos,
 * sin espacios, sin puntos y sin guiones consecutivos. Es la regla que comparten
 * artículos, etiquetas y páginas, de modo que las URLs públicas sean estables.
 */

export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const SLUG_MIN_LENGTH = 2;
export const SLUG_MAX_LENGTH = 120;

/** Quita acentos y resuelve caracteres tipográficos frecuentes en español. */
function deaccent(input: string): string {
  return input
    .replace(/[ñÑ]/g, "n")
    .replace(/[áàäâã]/gi, "a")
    .replace(/[éèëê]/gi, "e")
    .replace(/[íìïî]/gi, "i")
    .replace(/[óòöôõ]/gi, "o")
    .replace(/[úùüû]/gi, "u")
    .replace(/[çÇ]/gi, "c")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "");
}

/**
 * Convierte un texto en un slug válido: `"¿Cómo leer la UVT?"` →
 * `"como-leer-la-uvt"`.
 */
export function slugifyTitle(input: string): string {
  const base = deaccent(input)
    .toLowerCase()
    .replace(/['"`’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, SLUG_MAX_LENGTH)
    .replace(/-+$/g, "");
  return base;
}

/** Normaliza un slug ya escrito por el usuario (recorta, pasa a minúsculas y limpia). */
export function normalizeSlug(input: string): string {
  return slugifyTitle(input);
}

/** `true` si el valor ya cumple el patrón (no intenta arreglarlo). */
export function isValidSlug(input: string): boolean {
  return (
    input.length >= SLUG_MIN_LENGTH &&
    input.length <= SLUG_MAX_LENGTH &&
    SLUG_PATTERN.test(input)
  );
}

/**
 * Slug único dentro de un conjunto ya ocupado: `categoria`, `categoria-2`,
 * `categoria-3`… Se usa para etiquetas creadas desde el editor.
 */
export function uniqueSlug(base: string, taken: Iterable<string>): string {
  const normalized = normalizeSlug(base) || "sin-titulo";
  const used = new Set(taken);
  if (!used.has(normalized)) return normalized;

  const suffixBase = normalized.slice(0, SLUG_MAX_LENGTH - 4);
  for (let index = 2; index <= 999; index += 1) {
    const candidate = `${suffixBase}-${index}`;
    if (!used.has(candidate)) return candidate;
  }
  return `${suffixBase}-${Date.now().toString(36)}`;
}

/** Mensaje de validación reutilizable por los esquemas Zod. */
export const SLUG_VALIDATION_MESSAGE =
  "Usa solo minúsculas, números y guiones simples (sin espacios ni acentos).";
