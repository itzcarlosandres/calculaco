import { revalidatePath, revalidateTag } from "next/cache";
import { NextResponse } from "next/server";

import { logger } from "@/lib/logger";

/**
 * Revalidación de contenido tras un despliegue.
 *
 * El `next build` de la imagen se ejecuta sin base de datos (Dokploy/Docker), por
 * lo que las páginas se prerenderizan vacías. Al arrancar, el contenedor llama a
 * este endpoint para purgar la caché y regenerar las páginas con los datos
 * reales de PostgreSQL.
 *
 * Seguridad: requiere `REVALIDATE_SECRET` (cabecera `Authorization: Bearer …` o
 * `x-revalidate-secret`). Sin la variable configurada responde 503: nunca queda
 * abierto.
 */

export const dynamic = "force-dynamic";

function authorize(request: Request): boolean {
  const secret = process.env.REVALIDATE_SECRET?.trim();
  if (!secret) return false;

  const header = request.headers.get("authorization") ?? "";
  const bearer = header.toLowerCase().startsWith("bearer ")
    ? header.slice(7).trim()
    : "";
  const direct = request.headers.get("x-revalidate-secret")?.trim() ?? "";

  return bearer === secret || direct === secret;
}

async function handle(request: Request) {
  if (!process.env.REVALIDATE_SECRET?.trim()) {
    return NextResponse.json(
      {
        status: "disabled",
        message: "Configura REVALIDATE_SECRET para habilitar la revalidación por HTTP.",
      },
      { status: 503, headers: { "cache-control": "no-store" } },
    );
  }

  if (!authorize(request)) {
    return NextResponse.json(
      { status: "unauthorized" },
      { status: 401, headers: { "cache-control": "no-store", "www-authenticate": "Bearer" } },
    );
  }

  try {
    // Purga todo el árbol de páginas (layout raíz) y las cachés de datos con tag.
    revalidatePath("/", "layout");
    revalidateTag("seo:sitemap", "max");
    revalidateTag("search:index", "max");

    logger.info("Caché de contenido revalidada tras el despliegue");

    return NextResponse.json(
      {
        status: "ok",
        revalidatedAt: new Date().toISOString(),
        scope: ["/", "layout", "seo:sitemap", "search:index"],
      },
      { headers: { "cache-control": "no-store" } },
    );
  } catch (error) {
    logger.error("Fallo la revalidación de contenido", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { status: "error", message: "No se pudo revalidar la caché." },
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
