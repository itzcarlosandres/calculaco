import { headers } from "next/headers";

import { privacyHash } from "@/lib/crypto";

/**
 * Contexto de la petición para auditoría y limitación de tasa.
 *
 * La IP y el user-agent nunca se guardan en claro: se almacena
 * `privacyHash(...)` (HMAC-SHA256 con `AUTH_SECRET`) en `LoginAttempt`,
 * `Session` y `AuditLog`.
 */

export type RequestContext = {
  ip: string | null;
  ipHash: string | null;
  userAgent: string | null;
};

export const EMPTY_REQUEST_CONTEXT: RequestContext = {
  ip: null,
  ipHash: null,
  userAgent: null,
};

function extractIp(headerList: Headers): string | null {
  const forwarded = headerList.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first.slice(0, 128);
  }

  for (const name of ["x-real-ip", "cf-connecting-ip", "true-client-ip"]) {
    const value = headerList.get(name)?.trim();
    if (value) return value.slice(0, 128);
  }

  return null;
}

/** Construye el contexto a partir de un `Headers` (probable en pruebas). */
export function requestContextFromHeaders(headerList: Headers): RequestContext {
  const ip = extractIp(headerList);
  const userAgent = headerList.get("user-agent")?.slice(0, 512) ?? null;
  return {
    ip,
    ipHash: ip ? privacyHash(ip) : null,
    userAgent,
  };
}

/**
 * Contexto de la petición actual. Devuelve valores nulos fuera de una petición
 * (por ejemplo en un script o en una prueba unitaria).
 */
export async function getRequestContext(): Promise<RequestContext> {
  try {
    return requestContextFromHeaders(await headers());
  } catch {
    return EMPTY_REQUEST_CONTEXT;
  }
}
