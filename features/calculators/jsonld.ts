import { siteConfig } from "@/lib/site";

/**
 * Datos estructurados JSON-LD.
 *
 * Regla (docs/SEO.md): solo se publican tipos que describen lo que la página
 * realmente es. No se inventan reseñas, puntuaciones ni valoraciones.
 */

export type BreadcrumbEntry = { name: string; url: string };

export function breadcrumbList(entries: BreadcrumbEntry[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: entries.map((entry, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: entry.name,
      item: entry.url,
    })),
  };
}

export function websiteNode() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: siteConfig.name,
    url: siteConfig.url,
    inLanguage: siteConfig.locale,
    description: siteConfig.description,
    publisher: organizationNode(),
  };
}

export function organizationNode() {
  return {
    "@type": "Organization",
    name: siteConfig.name,
    url: siteConfig.url,
    logo: `${siteConfig.url}/icon.svg`,
    description: siteConfig.description,
  };
}

export function faqPageNode(faqs: ReadonlyArray<{ question: string; answer: string }>) {
  if (faqs.length === 0) return null;
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: faq.answer,
      },
    })),
  };
}

export function calculatorPageNode(options: {
  name: string;
  description: string;
  url: string;
  lastReviewedAt: string;
  categoryName: string;
}) {
  return {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: options.name,
    description: options.description,
    url: options.url,
    inLanguage: siteConfig.locale,
    dateModified: options.lastReviewedAt,
    isPartOf: { "@type": "WebSite", name: siteConfig.name, url: siteConfig.url },
    about: {
      "@type": "Thing",
      name: `Calculadora de ${options.categoryName.toLowerCase()} para Colombia`,
    },
  };
}

/** Convierte nodos JSON-LD en un único `@graph`, omitiendo los nulos. */
export function jsonLdGraph(nodes: Array<unknown>): string {
  const flattened = nodes
    .filter((node): node is Record<string, unknown> => Boolean(node))
    .map((node) => {
      const copy: Record<string, unknown> = { ...node };
      delete copy["@context"];
      return copy;
    });

  return JSON.stringify({
    "@context": "https://schema.org",
    "@graph": flattened,
  });
}
