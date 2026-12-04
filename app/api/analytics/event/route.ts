import { NextResponse } from "next/server";

import {
  ANALYTICS_MAX_BODY_BYTES,
  parseAnalyticsPayload,
} from "@/features/analytics/events";
import { privacyHash } from "@/lib/crypto";
import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import { RATE_LIMITS, rateLimit } from "@/lib/rate-limit";

/**
 * Registro de eventos de analítica interna.
 *
 * POST (sin cookies propias) con allowlist estricta:
 * - Tipos: `page_view`, `calculator_view`, `calculator_run`, `search`.
 * - Campos: ruta interna, slug de calculadora, término de búsqueda normalizado
 *   y `outcome` (`ok`/`blocked`). Cualquier otro campo se rechaza.
 * - Se rechaza de forma explícita cualquier payload con importes, salarios,
 *   ingresos, deudas o resultados. En ese caso no se escribe ningún registro.
 * - Rate limit por IP hasheada (`RATE_LIMITS.analytics`) y respeto a
 *   `DNT`/`Sec-GPC`.
 * - Nunca se guarda la IP en claro: solo `privacyHash(ip)`.
 *
 * Si la base de datos falla se responde 204 igualmente: la analítica es
 * best-effort y no debe afectar la experiencia del visitante.
 */

export const dynamic = "force-dynamic";

const NO_STORE = { "cache-control": "no-store, max-age=0" } as const;
const TEXT_HEADERS = { "content-type": "text/plain; charset=utf-8" } as const;

function clientIp(request: Request): string | null {
  const forwarded = request.headers.get("x-forwarded-for");
  const first = forwarded?.split(",")[0]?.trim();
  if (first && first.length <= 64) return first;

  const real = request.headers.get("x-real-ip")?.trim();
  if (real && real.length <= 64) return real;

  return null;
}

function hasPrivacySignal(request: Request): boolean {
  return (
    request.headers.get("dnt") === "1" ||
    request.headers.get("sec-gpc") === "1"
  );
}

export async function POST(request: Request): Promise<Response> {
  const declaredLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declaredLength) && declaredLength > ANALYTICS_MAX_BODY_BYTES) {
    return NextResponse.json(
      { error: "payload_invalido" },
      { status: 413, headers: NO_STORE },
    );
  }

  // El visitante pidió no ser rastreado: no se registra nada.
  if (hasPrivacySignal(request)) {
    return new Response(null, { status: 204, headers: NO_STORE });
  }

  try {
    const ipHash = privacyHash(clientIp(request) ?? "");

    const limit = rateLimit(
      `analytics:${ipHash || "sin-ip"}`,
      RATE_LIMITS.analytics,
    );
    if (!limit.ok) {
      return NextResponse.json(
        { error: "rate_limited" },
        {
          status: 429,
          headers: {
            ...NO_STORE,
            "retry-after": String(Math.max(1, Math.ceil(limit.retryAfterMs / 1000))),
          },
        },
      );
    }

    let raw: unknown;
    try {
      raw = await request.json();
    } catch {
      return NextResponse.json(
        { error: "payload_invalido" },
        { status: 400, headers: NO_STORE },
      );
    }

    const result = parseAnalyticsPayload(raw);
    if (!result.ok) {
      // No se repite el payload en la respuesta ni en el log (puede contener
      // datos sensibles que el cliente intentó enviar).
      return NextResponse.json(
        {
          error:
            result.reason === "sensitive_data"
              ? "datos_no_permitidos"
              : "payload_invalido",
        },
        { status: 400, headers: NO_STORE },
      );
    }

    const userAgent = request.headers.get("user-agent");
    await prisma.analyticsEvent.create({
      data: {
        kind: result.data.kind,
        path: result.data.path ?? null,
        calculatorSlug: result.data.calculatorSlug ?? null,
        searchTerm: result.data.searchTerm ?? null,
        ...(result.data.outcome
          ? { metadata: { outcome: result.data.outcome } }
          : {}),
        ipHash: ipHash || null,
        userAgentHash: userAgent ? privacyHash(userAgent) : null,
      },
    });

    return new Response(null, { status: 204, headers: NO_STORE });
  } catch (error) {
    logger.warn("No se pudo registrar el evento de analítica", {
      error: error instanceof Error ? error.message : String(error),
    });
    return new Response(null, { status: 204, headers: NO_STORE });
  }
}

export function GET(): Response {
  return new Response("Método no permitido", {
    status: 405,
    headers: { ...TEXT_HEADERS, allow: "POST", ...NO_STORE },
  });
}
