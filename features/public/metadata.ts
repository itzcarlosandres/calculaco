import type { Metadata } from "next";

import { siteConfig } from "@/lib/site";
import { absoluteUrl } from "@/services/public/content.service";

/**
 * Constructor de metadatos comunes del sitio público.
 *
 * No inventa campos: usa el título y la descripción reales de cada ruta, el
 * canonical absoluto y, cuando aplica, `robots.noindex` (búsqueda y
 * paginación inexistente). Open Graph y Twitter comparten los mismos valores.
 */
export function buildPageMetadata(options: {
  title: string;
  description: string;
  path: string;
  noindex?: boolean;
  type?: "website" | "article";
  imageUrl?: string | null;
}): Metadata {
  const url = absoluteUrl(options.path);
  const { title, description } = options;

  return {
    title,
    description,
    alternates: { canonical: url },
    ...(options.noindex
      ? { robots: { index: false, follow: true } }
      : {}),
    openGraph: {
      type: options.type ?? "website",
      locale: "es_CO",
      siteName: siteConfig.name,
      url,
      title: `${title} · ${siteConfig.name}`,
      description,
      ...(options.imageUrl ? { images: [{ url: options.imageUrl }] } : {}),
    },
    twitter: {
      card: "summary_large_image",
      title: `${title} · ${siteConfig.name}`,
      description,
      ...(options.imageUrl ? { images: [options.imageUrl] } : {}),
    },
  };
}
