import { z } from "zod";

import { isExcludedPath, normalizePathname } from "@/lib/seo/urls";

/**
 * Contrato de eventos de analítica interna.
 *
 * Allowlist estricta: solo estos tipos y estos campos. Se prohíbe de forma
 * explícita cualquier importe, salario, ingreso, deuda o resultado de una
 * calculadora: el evento describe **qué herramienta se usó**, nunca con qué
 * cifras (docs/SECURITY.md §1).
 *
 * El endpoint (`app/api/analytics/event`) y el helper cliente
 * (`features/analytics/track.ts`) comparten este módulo puro.
 */

export const ANALYTICS_ENDPOINT = "/api/analytics/event";

export const ANALYTICS_EVENT_KINDS = [
  "page_view",
  "calculator_view",
  "calculator_run",
  "search",
] as const;

export type AnalyticsEventKind = (typeof ANALYTICS_EVENT_KINDS)[number];

export const ANALYTICS_MAX_BODY_BYTES = 4_096;

const PATH_MAX_LENGTH = 200;
const SEARCH_TERM_MAX_LENGTH = 120;
const SLUG_MAX_LENGTH = 120;
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Claves que nunca se aceptan, ni siquiera como campo desconocido. Si llega
 * una, se rechaza el payload completo (no se “limpia” silenciosamente).
 */
const SENSITIVE_FIELD_PATTERN =
  /(salar|sueldo|ingres|income|amount|monto|deuda|debt|valor|value|result|pesos|cuota|balance|aporte|patrimonio|precio|price|bruto|neto|deduccion|comision)/i;

export type AnalyticsEventPayload = {
  kind: AnalyticsEventKind;
  path?: string;
  calculatorSlug?: string;
  searchTerm?: string;
  outcome?: "ok" | "blocked";
};

export type NormalizedAnalyticsEvent = {
  kind: AnalyticsEventKind;
  path?: string;
  calculatorSlug?: string;
  searchTerm?: string;
  outcome?: "ok" | "blocked";
};

export function normalizeSearchTerm(value: string): string {
  return value
    .normalize("NFKC")
    .replace(/[\u0000-\u001f\u007f<>]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLocaleLowerCase("es-CO")
    .slice(0, SEARCH_TERM_MAX_LENGTH);
}

/**
 * Normaliza una ruta de página. Rechaza rutas externas, protocol-relative,
 * con caracteres de control y las rutas reservadas (panel, API, login…): la
 * analítica interna nunca observa esas zonas.
 */
export function normalizeAnalyticsPath(value: string): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return null;
  if (trimmed.length > PATH_MAX_LENGTH) return null;
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) return null;

  const normalized = normalizePathname(trimmed);
  if (normalized.length > PATH_MAX_LENGTH) return null;
  if (isExcludedPath(normalized)) return null;
  return normalized;
}

const baseSchema = z.strictObject({
  kind: z.enum(ANALYTICS_EVENT_KINDS),
  path: z.string().max(PATH_MAX_LENGTH).optional(),
  calculatorSlug: z.string().max(SLUG_MAX_LENGTH).optional(),
  searchTerm: z.string().max(SEARCH_TERM_MAX_LENGTH).optional(),
  outcome: z.enum(["ok", "blocked"]).optional(),
});

export const analyticsEventSchema = baseSchema.superRefine((value, ctx) => {
  if (value.path !== undefined && !normalizeAnalyticsPath(value.path)) {
    ctx.addIssue({
      code: "custom",
      path: ["path"],
      message: "La ruta no es una ruta interna pública válida.",
    });
  }

  if (value.calculatorSlug !== undefined && !SLUG_PATTERN.test(value.calculatorSlug)) {
    ctx.addIssue({
      code: "custom",
      path: ["calculatorSlug"],
      message: "El slug de la calculadora no es válido.",
    });
  }

  if (value.kind === "search") {
    if (!value.searchTerm || normalizeSearchTerm(value.searchTerm) === "") {
      ctx.addIssue({
        code: "custom",
        path: ["searchTerm"],
        message: "Los eventos de búsqueda requieren un término no vacío.",
      });
    }
  }

  if (value.kind === "calculator_view" || value.kind === "calculator_run") {
    if (!value.calculatorSlug) {
      ctx.addIssue({
        code: "custom",
        path: ["calculatorSlug"],
        message: "Los eventos de calculadora requieren el slug.",
      });
    }
  }

  if (value.kind === "page_view" && !value.path) {
    ctx.addIssue({
      code: "custom",
      path: ["path"],
      message: "Los eventos de página requieren la ruta.",
    });
  }
});

/**
 * Recorre el payload original buscando claves prohibidas (también anidadas).
 * Se ejecuta antes de validar para poder responder con un motivo explícito.
 */
export function containsSensitiveField(value: unknown, depth = 0): boolean {
  if (depth > 4 || value === null || typeof value !== "object") return false;
  if (Array.isArray(value)) {
    return value.some((item) => containsSensitiveField(item, depth + 1));
  }
  return Object.entries(value as Record<string, unknown>).some(
    ([key, item]) =>
      SENSITIVE_FIELD_PATTERN.test(key) || containsSensitiveField(item, depth + 1),
  );
}

/** Normaliza los valores del payload validado; `null` si algo queda inválido. */
export function normalizeEventInput(
  input: AnalyticsEventPayload,
): NormalizedAnalyticsEvent | null {
  const result: NormalizedAnalyticsEvent = { kind: input.kind };

  if (input.calculatorSlug !== undefined) {
    if (!SLUG_PATTERN.test(input.calculatorSlug)) return null;
    result.calculatorSlug = input.calculatorSlug;
  }

  if (input.searchTerm !== undefined) {
    const searchTerm = normalizeSearchTerm(input.searchTerm);
    if (!searchTerm) return null;
    result.searchTerm = searchTerm;
  }

  if (input.path !== undefined) {
    const path = normalizeAnalyticsPath(input.path);
    if (!path) return null;
    result.path = path;
  }

  if (input.outcome !== undefined) result.outcome = input.outcome;

  return result;
}

export type AnalyticsParseResult =
  | { ok: true; data: NormalizedAnalyticsEvent }
  | { ok: false; reason: "sensitive_data" | "invalid_payload" };

/** Validación completa usada por el endpoint. */
export function parseAnalyticsPayload(input: unknown): AnalyticsParseResult {
  if (input === null || typeof input !== "object" || Array.isArray(input)) {
    return { ok: false, reason: "invalid_payload" };
  }

  if (containsSensitiveField(input)) {
    return { ok: false, reason: "sensitive_data" };
  }

  const parsed = analyticsEventSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, reason: "invalid_payload" };
  }

  const normalized = normalizeEventInput(parsed.data);
  if (!normalized) return { ok: false, reason: "invalid_payload" };

  return { ok: true, data: normalized };
}

/**
 * Respeta señales de privacidad del navegador: Do Not Track y Global Privacy
 * Control. Si el usuario las activó, no se envía ni registra el evento.
 */
export function clientAllowsAnalytics(): boolean {
  if (typeof navigator === "undefined") return false;
  const nav = navigator as Navigator & {
    doNotTrack?: string | null;
    globalPrivacyControl?: boolean;
  };
  if (nav.doNotTrack === "1") return false;
  if (nav.globalPrivacyControl === true) return false;
  return true;
}
