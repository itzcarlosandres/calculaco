import { siteConfig } from "@/lib/site";

import { absoluteUrl, joinSiteUrl } from "./urls";

/**
 * Nodos JSON-LD del sitio.
 *
 * Regla editorial (docs/SEO.md): solo se declara lo que la página realmente es.
 * - Nunca se agregan reseñas, puntuaciones (`aggregateRating`, `review`,
 *   `ratingValue`) ni datos de terceros que no existan.
 * - Un nodo con datos incompletos se omite o se deja sin el campo; no se
 *   rellena con valores de ejemplo.
 * - Los textos provienen del CMS (contenido controlado); aun así la
 *   serialización escapa `<`, `>` y `&` para que un `</script>` literal no
 *   cierre la etiqueta.
 *
 * Este módulo duplica el mínimo imprescindible de
 * `features/calculators/jsonld.ts` (que se mantiene intacto y no se importa
 * desde `lib/` para no invertir la dirección de las capas).
 */

export const SCHEMA_CONTEXT = "https://schema.org";

export type JsonLdNode = Record<string, unknown> & { "@type": string };

export type BreadcrumbEntry = { name: string; url: string };

export type ArticleNodeInput = {
  name: string;
  description?: string | null;
  path: string;
  image?: string | null;
  publishedTime?: string | null;
  modifiedTime?: string | null;
  authorName?: string | null;
  section?: string | null;
};

export type CollectionPageInput = {
  name: string;
  description?: string | null;
  path: string;
  items?: ReadonlyArray<{ name: string; url: string }>;
};

/** Organization dueña del sitio (sin redes sociales inventadas). */
export function organizationNode(): JsonLdNode {
  return {
    "@type": "Organization",
    name: siteConfig.name,
    url: `${siteConfig.url}/`,
    logo: {
      "@type": "ImageObject",
      url: `${siteConfig.url}/icon.svg`,
    },
    description: siteConfig.description,
  };
}

/** WebSite con SearchAction apuntando a la búsqueda interna real (`/buscar?q=`). */
export function websiteNode(): JsonLdNode {
  return {
    "@type": "WebSite",
    name: siteConfig.name,
    alternateName: siteConfig.shortName,
    url: `${siteConfig.url}/`,
    inLanguage: siteConfig.locale,
    description: siteConfig.description,
    publisher: organizationNode(),
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${siteConfig.url}/buscar?q={search_term_string}`,
      },
      "query-input": "required name=search_term_string",
    },
  };
}

export function breadcrumbListNode(entries: ReadonlyArray<BreadcrumbEntry>): JsonLdNode | null {
  if (entries.length === 0) return null;
  return {
    "@type": "BreadcrumbList",
    itemListElement: entries.map((entry, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: entry.name,
      item: entry.url,
    })),
  };
}

export function articleNode(input: ArticleNodeInput): JsonLdNode {
  const url = absoluteUrl(input.path);
  return {
    "@type": "Article",
    headline: input.name,
    ...(input.description ? { description: input.description } : {}),
    mainEntityOfPage: { "@type": "WebPage", "@id": url },
    url,
    inLanguage: siteConfig.locale,
    ...(input.image ? { image: absoluteUrl(input.image) } : {}),
    ...(input.publishedTime ? { datePublished: input.publishedTime } : {}),
    ...(input.modifiedTime ? { dateModified: input.modifiedTime } : {}),
    ...(input.authorName
      ? { author: { "@type": "Person", name: input.authorName } }
      : {}),
    ...(input.section ? { articleSection: input.section } : {}),
    publisher: organizationNode(),
  };
}

/** Página de listado (categoría, blog, guías). Sin promesas de cantidad. */
export function collectionPageNode(input: CollectionPageInput): JsonLdNode {
  const items = (input.items ?? []).slice(0, 20);
  return {
    "@type": "CollectionPage",
    name: input.name,
    ...(input.description ? { description: input.description } : {}),
    url: absoluteUrl(input.path),
    inLanguage: siteConfig.locale,
    isPartOf: {
      "@type": "WebSite",
      name: siteConfig.name,
      url: `${siteConfig.url}/`,
    },
    ...(items.length > 0
      ? {
          mainEntity: {
            "@type": "ItemList",
            numberOfItems: items.length,
            itemListElement: items.map((item, index) => ({
              "@type": "ListItem",
              position: index + 1,
              name: item.name,
              url: item.url,
            })),
          },
        }
      : {}),
  };
}

export function faqPageNode(
  faqs: ReadonlyArray<{ question: string; answer: string }>,
): JsonLdNode | null {
  const valid = faqs.filter(
    (faq) => faq.question.trim() !== "" && faq.answer.trim() !== "",
  );
  if (valid.length === 0) return null;
  return {
    "@type": "FAQPage",
    mainEntity: valid.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: { "@type": "Answer", text: faq.answer },
    })),
  };
}

/**
 * Une varios nodos en un solo `@graph`. Se elimina el `@context` individual de
 * cada nodo para no repetirlo.
 */
export function jsonLdGraph(
  nodes: ReadonlyArray<JsonLdNode | null | undefined>,
): Record<string, unknown> {
  const graph = nodes
    .filter((node): node is JsonLdNode => Boolean(node))
    .map((node) => {
      const copy: Record<string, unknown> = { ...node };
      delete copy["@context"];
      return copy;
    });

  return { "@context": SCHEMA_CONTEXT, "@graph": graph };
}

/**
 * Serializa JSON-LD de forma segura para insertarlo con
 * `dangerouslySetInnerHTML`. Escapa los caracteres que podrían cerrar la
 * etiqueta `<script>` o romper el HTML.
 */
export function serializeJsonLd(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

/** URL absoluta de un nodo con `url`/`item` relativos (utilidad de pruebas). */
export function resolveSiteUrl(path: string): string {
  return joinSiteUrl(siteConfig.url, path);
}
