import { NextResponse } from "next/server";

import { getAdsConfig } from "@/features/ads/service";

/**
 * `/ads.txt` dinámico.
 *
 * - Devuelve exactamente el contenido configurado en
 *   `SiteSetting["ads.adsTxtContent"]` (text/plain), sin generar registros.
 * - Si no hay contenido configurado responde 404. No se inventan cuentas ni
 *   certificados: mientras no exista una cuenta real de AdSense, el archivo no
 *   existe.
 * - `Cache-Control` público de 1 h; el contenido se administra desde el panel.
 */

export const dynamic = "force-dynamic";

const TEXT_HEADERS = {
  "content-type": "text/plain; charset=utf-8",
  "x-content-type-options": "nosniff",
} as const;

export async function GET(): Promise<Response> {
  try {
    const { adsTxtContent } = await getAdsConfig();

    if (!adsTxtContent) {
      return new NextResponse(null, {
        status: 404,
        headers: { ...TEXT_HEADERS, "cache-control": "no-store" },
      });
    }

    return new NextResponse(`${adsTxtContent}\n`, {
      status: 200,
      headers: { ...TEXT_HEADERS, "cache-control": "public, max-age=3600" },
    });
  } catch {
    // Configuración ilegible: se comporta como "no configurado".
    return new NextResponse(null, {
      status: 404,
      headers: { ...TEXT_HEADERS, "cache-control": "no-store" },
    });
  }
}
