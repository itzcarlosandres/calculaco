"use client";

import { isConsentGranted } from "@/features/ads/consent";

import {
  ANALYTICS_ENDPOINT,
  ANALYTICS_MAX_BODY_BYTES,
  analyticsEventSchema,
  clientAllowsAnalytics,
  normalizeEventInput,
  type AnalyticsEventPayload,
} from "./events";

/**
 * Envío de eventos de analítica interna (cliente).
 *
 * Garantías:
 * - No envía datos del usuario: solo tipo de evento, slug de calculadora,
 *   término de búsqueda normalizado y ruta. Nunca importes, salarios ni
 *   resultados.
 * - Requiere consentimiento de analítica (opt-in) y respeta Do Not Track/GPC.
 * - No lanza nunca: un fallo de red no afecta la interfaz.
 * - Revalida el payload contra la misma allowlist del servidor.
 */
export function trackEvent(input: AnalyticsEventPayload): boolean {
  if (typeof window === "undefined") return false;
  if (!clientAllowsAnalytics()) return false;
  if (!isConsentGranted("analytics")) return false;

  const normalized = normalizeEventInput(input);
  if (!normalized) return false;

  const parsed = analyticsEventSchema.safeParse(normalized);
  if (!parsed.success) return false;

  let body: string;
  try {
    body = JSON.stringify(parsed.data);
  } catch {
    return false;
  }
  if (body.length > ANALYTICS_MAX_BODY_BYTES) return false;

  try {
    if (typeof navigator.sendBeacon === "function") {
      const blob = new Blob([body], { type: "application/json" });
      if (navigator.sendBeacon(ANALYTICS_ENDPOINT, blob)) return true;
    }

    void fetch(ANALYTICS_ENDPOINT, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
      keepalive: true,
      credentials: "omit",
    }).catch(() => {
      // La analítica es best-effort: se ignora cualquier error.
    });
    return true;
  } catch {
    return false;
  }
}

/** Atajos legibles para las páginas y componentes. */
export function trackPageView(path: string): boolean {
  return trackEvent({ kind: "page_view", path });
}

export function trackSearch(searchTerm: string): boolean {
  return trackEvent({ kind: "search", searchTerm });
}

export function trackCalculatorView(calculatorSlug: string, path?: string): boolean {
  return trackEvent({
    kind: "calculator_view",
    calculatorSlug,
    ...(path ? { path } : {}),
  });
}

export function trackCalculatorRun(
  calculatorSlug: string,
  outcome: "ok" | "blocked",
): boolean {
  return trackEvent({
    kind: "calculator_run",
    calculatorSlug,
    outcome,
  });
}
