/**
 * Consentimiento de cookies para publicidad y analítica.
 *
 * El sitio público es ISR: leer cookies en un Server Component lo volvería
 * dinámico (ADR-003). Por eso el consentimiento se guarda en una cookie
 * **legible por JavaScript** (`SameSite=Lax`, 180 días) y la carga de terceros
 * se decide en el cliente:
 * - `AdUnit` solo monta la unidad y el script de AdSense si `ads` está aceptado.
 * - `AnalyticsProvider` solo carga GA4 si `analytics` está aceptado.
 *
 * La cookie no contiene datos personales, solo `accepted`/`rejected`.
 *
 * Para el EEE y Reino Unido se exige una CMP certificada por Google; este
 * banner **no** lo es (ver docs/SEO.md). La publicidad debe permanecer apagada
 * para ese tráfico hasta integrar una CMP válida.
 */

export const CONSENT_COOKIE_NAME = "calculaco_consent";
export const CONSENT_CHANGE_EVENT = "calculaco:consent-change";
/** 180 días, recomendación habitual de la AEPD para re-solicitar el consentimiento. */
export const CONSENT_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 180;

export type ConsentDecision = "accepted" | "rejected";
export type ConsentCategory = "ads" | "analytics";

export type ConsentState = {
  decision: ConsentDecision | null;
  ads: boolean;
  analytics: boolean;
};

const NO_DECISION: ConsentState = {
  decision: null,
  ads: false,
  analytics: false,
};

export function parseConsentCookie(value: unknown): ConsentState {
  if (typeof value !== "string") return NO_DECISION;

  let raw = value;
  try {
    raw = decodeURIComponent(value);
  } catch {
    // valor corrupto: se trata como ausencia de decisión
    return NO_DECISION;
  }

  const normalized = raw.trim().toLowerCase();
  if (normalized === "accepted") {
    return { decision: "accepted", ads: true, analytics: true };
  }
  if (normalized === "rejected") {
    return { decision: "rejected", ads: false, analytics: false };
  }
  return NO_DECISION;
}

function cookieFromHeader(cookieHeader: string | null | undefined): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const [name, ...rest] = part.split("=");
    if (name?.trim() === CONSENT_COOKIE_NAME) {
      return rest.join("=").trim();
    }
  }
  return null;
}

/** Lee la decisión del documento (cliente) o de una cabecera `Cookie`. */
export function readConsentCookie(cookieHeader?: string | null): ConsentState {
  if (typeof cookieHeader === "string") {
    return parseConsentCookie(cookieFromHeader(cookieHeader));
  }
  if (typeof document === "undefined") return NO_DECISION;
  return parseConsentCookie(cookieFromHeader(document.cookie));
}

export function isConsentGranted(category: ConsentCategory): boolean {
  return readConsentCookie()[category];
}

/** Guarda la decisión y notifica a los componentes suscritos. */
export function writeConsent(decision: ConsentDecision): ConsentState {
  const state: ConsentState =
    decision === "accepted"
      ? { decision: "accepted", ads: true, analytics: true }
      : { decision: "rejected", ads: false, analytics: false };

  if (typeof document !== "undefined") {
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${CONSENT_COOKIE_NAME}=${decision}; Max-Age=${CONSENT_COOKIE_MAX_AGE_SECONDS}; Path=/; SameSite=Lax${secure}`;
  }

  emitConsentChange(state);
  return state;
}

export function emitConsentChange(state: ConsentState): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(CONSENT_CHANGE_EVENT, { detail: state }));
}

/** Suscripción al cambio de consentimiento (devuelve la función de limpieza). */
export function subscribeToConsent(
  listener: (state: ConsentState) => void,
): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = (event: Event) => {
    const detail = (event as CustomEvent<ConsentState>).detail;
    listener(detail ?? readConsentCookie());
  };
  window.addEventListener(CONSENT_CHANGE_EVENT, handler);
  return () => window.removeEventListener(CONSENT_CHANGE_EVENT, handler);
}
