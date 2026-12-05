import { NextResponse } from "next/server";
import { headers } from "next/headers";

import { privacyHash } from "@/lib/crypto";
import { RATE_LIMITS, rateLimit } from "@/lib/rate-limit";
import { cleanQuery } from "@/lib/search/normalize";
import type { SearchEntryType } from "@/services/search/index.service";
import { searchSiteIndex } from "@/services/search/index.service";

/**
 * Autocompletado del buscador.
 *
 * Devuelve hasta 8 sugerencias (calculadoras, categorías, artículos y páginas)
 * con normalización sin tildes y sinónimos. Límites: mínimo 2 caracteres, rate
 * limit por IP hasheada y respuesta `no-store` (nunca se cachea una consulta).
 */

export const dynamic = "force-dynamic";

const TYPE_LABELS: Record<SearchEntryType, string> = {
  calculadora: "Calculadora",
  categoria: "Categoría",
  articulo: "Artículo",
  pagina: "Página",
};

export async function GET(request: Request) {
  const url = new URL(request.url);
  const query = cleanQuery(url.searchParams.get("q") ?? "");
  const noStore = { "cache-control": "no-store" } as const;

  if (query.length < 2) {
    return NextResponse.json({ query, suggestions: [] }, { headers: noStore });
  }

  const headerList = await headers();
  const forwarded = headerList.get("x-forwarded-for") ?? "";
  const ip = forwarded.split(",")[0]?.trim() || headerList.get("x-real-ip") || "local";
  const limit = rateLimit(`suggest:${privacyHash(ip)}`, RATE_LIMITS.search);

  if (!limit.ok) {
    return NextResponse.json(
      { query, suggestions: [], error: "rate_limited" },
      {
        status: 429,
        headers: { ...noStore, "retry-after": String(Math.ceil(limit.retryAfterMs / 1000)) },
      },
    );
  }

  try {
    const hits = await searchSiteIndex({ query, limit: 8 });

    return NextResponse.json(
      {
        query,
        suggestions: hits.map((hit) => ({
          type: hit.type,
          typeLabel: TYPE_LABELS[hit.type],
          label: hit.title,
          description: hit.description,
          href: hit.href,
          icon: hit.icon ?? null,
          categoryName: hit.categoryName ?? null,
        })),
      },
      { headers: noStore },
    );
  } catch {
    return NextResponse.json({ query, suggestions: [] }, { headers: noStore });
  }
}
