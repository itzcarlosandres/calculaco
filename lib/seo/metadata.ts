import type { Metadata } from "next";

import { siteConfig } from "@/lib/site";

import { absoluteUrl } from "./urls";

/**
 * Constructor único de metadatos para las rutas del sitio público.
 *
 * - El `title` que recibe es el título de la página **sin** el sufijo de marca:
 *   la plantilla `%s · CalculaCO` de `app/layout.tsx` agrega el sufijo.
 * - El canonical siempre es absoluto y se deriva de `NEXT_PUBLIC_SITE_URL`.
 * - `noindex` desactiva indexación y seguimiento (borradores, búsqueda interna,
 *   páginas legales marcadas como noindex).
 * - Open Graph y Twitter reutilizan el mismo título/descripción/imagen para no
 *   divergir. No se generan imágenes que no existan.
 */

export type PageMetadataType = "website" | "article";

export type PageMetadataInput = {
  /** Título de la página, sin sufijo de marca. */
  title: string;
  /** Meta descripción (máx. ~160 caracteres recomendado). */
  description?: string;
  /** Ruta interna (`/calculadoras/...`) o URL absoluta del mismo sitio. */
  path: string;
  /** Imagen OG absoluta o ruta interna (p. ej. `/media/og/x.png`). */
  image?: string | null;
  imageAlt?: string;
  noindex?: boolean;
  type?: PageMetadataType;
  /** Solo para `type: "article"`. Fechas ISO o `Date`. */
  publishedTime?: string | Date | null;
  modifiedTime?: string | Date | null;
};

function isoDate(value: string | Date | null | undefined): string | undefined {
  if (!value) return undefined;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

export function buildPageMetadata(input: PageMetadataInput): Metadata {
  const title = input.title.trim() || siteConfig.name;
  const description = input.description?.trim() || siteConfig.description;
  const canonical = absoluteUrl(input.path);
  const image = input.image?.trim() ? absoluteUrl(input.image.trim()) : undefined;
  const type: PageMetadataType = input.type === "article" ? "article" : "website";
  const noindex = input.noindex === true;

  const publishedTime = type === "article" ? isoDate(input.publishedTime) : undefined;
  const modifiedTime = type === "article" ? isoDate(input.modifiedTime) : undefined;

  const robots: Metadata["robots"] = noindex
    ? {
        index: false,
        follow: false,
        googleBot: {
          index: false,
          follow: false,
          "max-image-preview": "none",
          "max-snippet": 0,
          "max-video-preview": 0,
        },
      }
    : {
        index: true,
        follow: true,
        googleBot: {
          index: true,
          follow: true,
          "max-image-preview": "large",
          "max-snippet": -1,
          "max-video-preview": -1,
        },
      };

  return {
    title,
    description,
    alternates: { canonical },
    robots,
    openGraph: {
      type,
      title,
      description,
      url: canonical,
      siteName: siteConfig.name,
      locale: "es_CO",
      ...(image
        ? {
            images: [
              {
                url: image,
                width: 1200,
                height: 630,
                alt: input.imageAlt?.trim() || title,
              },
            ],
          }
        : {}),
      ...(publishedTime ? { publishedTime } : {}),
      ...(modifiedTime ? { modifiedTime } : {}),
    },
    twitter: {
      card: image ? "summary_large_image" : "summary",
      title,
      description,
      ...(image ? { images: [image] } : {}),
    },
  };
}
