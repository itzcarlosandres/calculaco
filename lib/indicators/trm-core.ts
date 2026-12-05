/**
 * Núcleo puro de la TRM (sin red ni base de datos) para pruebas y reutilización.
 *
 * Fuente: dataset «TRM» de la Superintendencia Financiera publicado en
 * datos.gov.co (`ceyp-9c7c`).
 */

export const TRM_DATASET_URL = "https://www.datos.gov.co/resource/ceyp-9c7c.json";
export const TRM_DATASET_PAGE = "https://www.datos.gov.co/Econom-a-y-Finanzas/TRM/ceyp-9c7c";

/** Antigüedad máxima (horas) antes de volver a consultar la fuente. */
export const TRM_MAX_AGE_HOURS_DEFAULT = 6;

export type TrmQuote = {
  value: number;
  validFrom: string;
  validTo: string | null;
};

/**
 * Interpreta la primera fila del dataset. Devuelve `null` si el payload no trae
 * un valor y una vigencia válidos: nunca se inventa una TRM.
 */
export function parseTrmPayload(payload: unknown): TrmQuote | null {
  if (!Array.isArray(payload) || payload.length === 0) return null;

  const row = payload[0] as Record<string, unknown> | null;
  if (!row || typeof row !== "object") return null;

  const rawValue = row.valor;
  const rawFrom = row.vigenciadesde;

  if (typeof rawFrom !== "string" || rawFrom.length < 10) return null;

  const value = Number(rawValue);
  if (!Number.isFinite(value) || value <= 0) return null;

  const validFrom = rawFrom.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(validFrom)) return null;

  const rawTo = row.vigenciahasta;
  const validTo = typeof rawTo === "string" && /^\d{4}-\d{2}-\d{2}/.test(rawTo)
    ? rawTo.slice(0, 10)
    : null;

  return { value, validFrom, validTo };
}

/** ¿El dato guardado es más viejo que la ventana permitida? */
export function isTrmStale(options: {
  verifiedAt: Date | string | null;
  now?: Date;
  maxAgeHours?: number;
}): boolean {
  const { verifiedAt, now = new Date(), maxAgeHours = TRM_MAX_AGE_HOURS_DEFAULT } = options;

  if (!verifiedAt) return true;

  const verified = typeof verifiedAt === "string" ? new Date(verifiedAt) : verifiedAt;
  if (Number.isNaN(verified.getTime())) return true;

  const ageMs = now.getTime() - verified.getTime();
  if (ageMs < 0) return false; // Fecha futura: no forzar consultas en bucle.
  return ageMs > maxAgeHours * 60 * 60 * 1000;
}

/** URL del dataset ordenada por vigencia descendente (última TRM publicada). */
export function trmQueryUrl(): string {
  return `${TRM_DATASET_URL}?$limit=1&$order=vigenciadesde%20DESC`;
}
