import { siteConfig } from "@/lib/site";

/**
 * Datos estructurados de artículos y páginas administrables.
 *
 * Regla (docs/ARCHITECTURE.md y política editorial): solo se declara lo que la
 * página es realmente. Sin reseñas, sin valoraciones, sin autoría inventada
 * (se usa el autor registrado en el CMS).
 */

export function articleNode(options: {
  title: string;
  description: string;
  url: string;
  datePublished: string;
  dateModified: string;
  authorName: string;
  section: string | null;
  keywords: string[];
  imageUrl?: string | null;
}) {
  const node: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: options.title,
    description: options.description,
    mainEntityOfPage: { "@type": "WebPage", "@id": options.url },
    url: options.url,
    datePublished: options.datePublished,
    dateModified: options.dateModified,
    inLanguage: siteConfig.locale,
    author: {
      "@type": "Person",
      name: options.authorName,
    },
    publisher: {
      "@type": "Organization",
      name: siteConfig.name,
      url: siteConfig.url,
      logo: {
        "@type": "ImageObject",
        url: `${siteConfig.url}/icon.svg`,
      },
    },
    isPartOf: {
      "@type": "WebSite",
      name: siteConfig.name,
      url: siteConfig.url,
    },
  };

  if (options.section) node.articleSection = options.section;
  if (options.keywords.length > 0) node.keywords = options.keywords.join(", ");
  if (options.imageUrl) node.image = [options.imageUrl];

  return node;
}

export function webPageNode(options: {
  name: string;
  description: string;
  url: string;
  dateModified?: string;
}) {
  return {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: options.name,
    description: options.description,
    url: options.url,
    inLanguage: siteConfig.locale,
    isPartOf: { "@type": "WebSite", name: siteConfig.name, url: siteConfig.url },
    ...(options.dateModified ? { dateModified: options.dateModified } : {}),
  };
}
