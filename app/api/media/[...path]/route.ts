import type { NextRequest } from "next/server";

import {
  IMMUTABLE_CACHE_CONTROL,
  contentDispositionFor,
  isRejectedWidthParam,
  parseWidthParam,
} from "@/features/admin/media/lib/serve";
import { loadMediaForServing } from "@/services/media";

/**
 * Servido de la biblioteca multimedia.
 *
 * - Solo se sirven archivos registrados en la base de datos y con MIME de la
 *   allowlist (imágenes y PDF): nunca ejecutables ni tipos deducidos del disco.
 * - La ruta se valida contra `MEDIA_ROOT` (sin traversal); `..`, rutas absolutas
 *   y separadores de Windows se rechazan antes de tocar el sistema de archivos.
 * - `?w=<ancho>` devuelve una variante redimensionada con `sharp` usando una
 *   allowlist de anchos (320/640/960/1280/1920).
 * - El contenido es inmutable (nombre único con UUID) → caché de un año.
 */

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'none'; script-src 'none'; sandbox",
  "Cross-Origin-Resource-Policy": "same-site",
};

function errorResponse(status: number, message: string): Response {
  return new Response(message, {
    status,
    headers: {
      ...SECURITY_HEADERS,
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> },
): Promise<Response> {
  const { path: segments } = await params;
  const rawWidth = request.nextUrl.searchParams.get("w");

  if (isRejectedWidthParam(rawWidth)) {
    return errorResponse(
      400,
      "Ancho no permitido. Usa 320, 640, 960, 1280 o 1920.",
    );
  }

  const served = await loadMediaForServing(segments, parseWidthParam(rawWidth));
  if (!served) return errorResponse(404, "Archivo no encontrado.");

  const etagSuffix = rawWidth ? `-w${rawWidth}` : "";
  // Copia a un `Uint8Array<ArrayBuffer>`: en TS 5.9 el tipo genérico de `Buffer`
  // (`ArrayBufferLike`) no satisface `BodyInit`, que exige `ArrayBuffer`.
  const body = new Uint8Array(served.buffer);
  // El cast es seguro: en el runtime de Node `Uint8Array` es un `BodyInit` válido;
  // la fricción es solo del tipado genérico de los ArrayBuffer en TS 5.9.
  return new Response(body as unknown as BodyInit, {
    status: 200,
    headers: {
      ...SECURITY_HEADERS,
      "Content-Type": served.mimeType,
      "Content-Length": String(served.buffer.byteLength),
      "Cache-Control": IMMUTABLE_CACHE_CONTROL,
      "Content-Disposition": contentDispositionFor(
        served.mimeType,
        served.originalName,
      ),
      ETag: `"${served.checksum}${etagSuffix}"`,
    },
  });
}

/** Respuesta a HEAD sin cuerpo (mismos encabezados que GET). */
export async function HEAD(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
): Promise<Response> {
  const response = await GET(request, context);
  return new Response(null, {
    status: response.status,
    headers: response.headers,
  });
}
