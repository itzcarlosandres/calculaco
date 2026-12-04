import type { MetadataRoute } from "next";

import { buildRobotsConfig } from "@/lib/seo/robots";
import { getConfiguredRobotsDisallow } from "@/lib/seo/robots.server";
import { siteConfig } from "@/lib/site";

/**
 * `robots.txt` generado.
 *
 * - Producción: permite el sitio, bloquea panel/API/autenticación/búsqueda y
 *   suma la lista administrable `seo.robotsDisallow`; declara el sitemap
 *   absoluto.
 * - Otros entornos (`NODE_ENV !== "production"`): `Disallow: /` para que un
 *   staging público no se indexe por accidente. Se documenta en docs/SEO.md.
 */

// Literal obligatorio: Next no evalúa identificadores importados en el segment
// config (el build falla con «Invalid segment configuration export»). Misma
// ventana que `SITEMAP_REVALIDATE_SECONDS` de `lib/seo/sitemap-data.ts`.
export const revalidate = 3600;

export default async function robots(): Promise<MetadataRoute.Robots> {
  const configuredDisallow = await getConfiguredRobotsDisallow();

  return buildRobotsConfig({
    baseUrl: siteConfig.url,
    isProduction: process.env.NODE_ENV === "production",
    configuredDisallow,
  });
}
