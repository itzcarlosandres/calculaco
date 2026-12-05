import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";

import { forceRefreshTrm, refreshTrmIfStale } from "@/lib/indicators/trm";
import { logger } from "@/lib/logger";

/**
 * Endpoint de refresco de indicadores (para cron externo o monitorización).
 *
 * Autenticación: cabecera `Authorization: Bearer <INDICATOR_REFRESH_SECRET>` o
 * `x-refresh-secret: <secreto>`. Si la variable no está configurada, el endpoint
 * responde 503: nunca queda abierto.
 *
 * Uso:
 *   GET  /api/indicators/refresh          → solo si el dato está vencido
 *   POST /api/indicators/refresh?force=1  → consulta la fuente siempre
 *
 * Tras actualizar, revalida la home para que el valor nuevo se vea sin esperar
 * la ventana de ISR.
 */

export const dynamic = "force-dynamic";

function authorized(request: Request): boolean {
  const secret = process.env.INDICATOR_REFRESH_SECRET?.trim();
  if (!secret) return false;

  const header = request.headers.get("authorization") ?? "";
  const bearer = header.toLowerCase().startsWith("bearer ")
    ? header.slice(7).trim()
    : "";
  const direct = request.headers.get("x-refresh-secret")?.trim() ?? "";

  return bearer === secret || direct === secret;
}

async function handle(request: Request) {
  const secret = process.env.INDICATOR_REFRESH_SECRET?.trim();

  if (!secret) {
    return NextResponse.json(
      {
        status: "disabled",
        message:
          "Configura INDICATOR_REFRESH_SECRET para habilitar el refresco automático por HTTP.",
      },
      { status: 503, headers: { "cache-control": "no-store" } },
    );
  }

  if (!authorized(request)) {
    return NextResponse.json(
      { status: "unauthorized" },
      { status: 401, headers: { "cache-control": "no-store", "www-authenticate": "Bearer" } },
    );
  }

  const url = new URL(request.url);
  const force = url.searchParams.get("force") === "1" && request.method === "POST";

  try {
    const result = force ? await forceRefreshTrm() : await refreshTrmIfStale();

    if (result.status === "updated") {
      // La home y la página de valores dependen del indicador.
      revalidatePath("/");
    }

    return NextResponse.json(
      { status: result.status, trm: result, revalidated: result.status === "updated" },
      { headers: { "cache-control": "no-store" } },
    );
  } catch (error) {
    logger.error("Fallo el refresco de indicadores", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { status: "error", message: "No se pudo refrescar la TRM." },
      { status: 500, headers: { "cache-control": "no-store" } },
    );
  }
}

export async function GET(request: Request) {
  return handle(request);
}

export async function POST(request: Request) {
  return handle(request);
}
