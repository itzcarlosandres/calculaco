import type { Metadata } from "next";

/**
 * Google Search Console.
 *
 * No existe integración con la API: requiere credenciales OAuth 2.0 o una
 * service account con acceso a la propiedad. Este módulo declara el estado de
 * forma explícita en lugar de simular datos, y permite configurar únicamente
 * la verificación por metaetiqueta `google-site-verification`, que es lo único
 * que no necesita credenciales.
 *
 * La lectura de `SiteSetting`/`SEOSetting` está en
 * `lib/seo/search-console.server.ts` para que estas funciones puras puedan
 * probarse sin base de datos.
 */

export const SEARCH_CONSOLE_API_REQUIREMENTS = [
  "Credenciales OAuth 2.0 de una cuenta con acceso a la propiedad de Search Console",
  "o una service account con la API de Search Console habilitada y acceso delegado",
] as const;

export type SearchConsoleStatus = {
  state: "not_configured";
  apiAccess: "requires_credentials";
  requires: readonly string[];
  /** Token de la metaetiqueta; `null` si no está configurado. */
  verificationToken: string | null;
  /** Propiedad declarada (para mostrarla en el panel); puede ser null. */
  siteUrl: string | null;
  detail: string;
};

const VERIFICATION_TOKEN_PATTERN = /^[A-Za-z0-9_-]{16,128}$/;

/**
 * Google publica tokens de verificación URL-safe (base64). Se descarta
 * cualquier valor con espacios, HTML o longitud anómala para no inyectar
 * contenido arbitrario en `<meta name="google-site-verification">`.
 */
export function normalizeVerificationToken(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const token = value.trim();
  if (!VERIFICATION_TOKEN_PATTERN.test(token)) return null;
  return token;
}

export function normalizeSearchConsoleSite(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const site = value.trim();
  if (!site) return null;
  try {
    const url = new URL(site);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    return site;
  } catch {
    return null;
  }
}

/** Estado honesto: la API no está integrada aunque haya verificación. */
export function describeSearchConsoleStatus(input: {
  verificationToken?: string | null;
  siteUrl?: string | null;
}): SearchConsoleStatus {
  return {
    state: "not_configured",
    apiAccess: "requires_credentials",
    requires: SEARCH_CONSOLE_API_REQUIREMENTS,
    verificationToken: normalizeVerificationToken(input.verificationToken),
    siteUrl: normalizeSearchConsoleSite(input.siteUrl),
    detail:
      "La API de Search Console no está integrada porque faltan credenciales OAuth 2.0 o de service account. Solo se admite la verificación por metaetiqueta; no se muestran datos simulados.",
  };
}

/**
 * Metadatos de verificación. Se combinan con los del layout/raíz:
 * `{ ...metadata, ...(await buildSearchConsoleVerificationMetadata()) }`.
 */
export function buildVerificationMetadata(token: string | null): Metadata {
  const normalized = normalizeVerificationToken(token);
  return normalized ? { verification: { google: normalized } } : {};
}
