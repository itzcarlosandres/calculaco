import type { MetadataRoute } from "next";

import { logger } from "@/lib/logger";
import {
  emptySitemapSourceData,
  getSitemapSourceData,
  type SitemapSourceData,
} from "@/lib/seo/sitemap-data";
import { buildSitemapEntries } from "@/lib/seo/sitemap";
import { listLegalValueRoutes } from "@/services/legal-values.service";
import { siteConfig } from "@/lib/site";

/**
 * `sitemap.xml` dinámico.
 *
 * - Solo contenido publicado y no `noindex` (ver `lib/seo/sitemap.ts`).
 * - `lastModified` real desde `updatedAt`/`publishedAt`; nunca la fecha actual.
 * - La lectura de PostgreSQL está envuelta en `unstable_cache` (1 h, tag
 *   `seo:sitemap`), coherente con el ISR de las páginas públicas.
 * - Si la base de datos falla, el sitemap sigue respondiendo con las rutas
 *   estáticas en lugar de devolver un 500.
 */

// Literal obligatorio: Next no evalúa identificadores importados en el segment
// config (el build falla con «Invalid segment configuration export»). Debe
// coincidir con `SITEMAP_REVALIDATE_SECONDS` de `lib/seo/sitemap-data.ts`.
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  let data: SitemapSourceData = emptySitemapSourceData();

  try {
    data = await getSitemapSourceData();
  } catch (error) {
    logger.warn("Sitemap: no se pudo leer el contenido; se sirven rutas estáticas", {
      error: error instanceof Error ? error.message : String(error),
    });
  }

  const entries = buildSitemapEntries({
    baseUrl: siteConfig.url,
    ...data,
  });

  // Páginas de valores legales por año («salario mínimo 2026», «UVT 2026»…).
  // Se construyen desde las versiones verificadas de los parámetros.
  let legalEntries: MetadataRoute.Sitemap = [];
  try {
    const routes = await listLegalValueRoutes();
    legalEntries = routes.map((route) => ({
      url: `${siteConfig.url}${route.path}`,
      lastModified: route.lastModified,
      changeFrequency: route.changeFrequency,
      priority: route.priority,
    }));
  } catch (error) {
    logger.warn("Sitemap: no se pudieron añadir los valores legales", {
      error: error instanceof Error ? error.message : String(error),
    });
  }

  // Deduplicación por URL (por si una ruta estática ya venía del builder).
  const seen = new Set(entries.map((entry) => entry.url));
  return [...entries, ...legalEntries.filter((entry) => !seen.has(entry.url))];
}
