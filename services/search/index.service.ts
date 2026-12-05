import { unstable_cache } from "next/cache";

import {
  CALCULATOR_ALIASES,
  CATEGORY_ALIASES,
} from "@/calculators/search-aliases";
import { prisma } from "@/lib/db";
import { foldText, tokenize } from "@/lib/search/normalize";

/**
 * Índice de búsqueda del sitio.
 *
 * Se construye con el catálogo publicado y el contenido editorial, se cachea una
 * hora (tag `search:index`) y se filtra en memoria con normalización sin tildes
 * y sinónimos. Con el tamaño real del sitio (decenas de entradas) es más rápido
 * y más preciso que `ILIKE` en PostgreSQL, y no exige la extensión `unaccent`.
 */

export type SearchEntryType = "calculadora" | "categoria" | "articulo" | "pagina";

export type SearchEntry = {
  id: string;
  type: SearchEntryType;
  /** Slug interno (calculadora/artículo/página) para hidratar resultados. */
  slug?: string;
  title: string;
  description: string;
  href: string;
  icon?: string;
  /** Texto adicional para coincidencias (sinónimos, categoría, etiquetas). */
  keywords: string;
  categoryName?: string;
  /** Los artículos marcados como guía admiten el filtro «Guías». */
  isGuide?: boolean;
};

export type SearchHit = SearchEntry & { score: number };

const MAX_ENTRIES_PER_TYPE = 500;

function withAliases(
  aliases: Record<string, string[]>,
  key: string,
): string {
  return (aliases[key] ?? []).join(" ");
}

async function loadSearchIndex(): Promise<SearchEntry[]> {
  const [calculators, categories, articles, pages] = await Promise.all([
    prisma.calculator.findMany({
      where: { status: "PUBLISHED", deletedAt: null },
      orderBy: [{ order: "asc" }, { name: "asc" }],
      take: MAX_ENTRIES_PER_TYPE,
      select: {
        id: true,
        slug: true,
        name: true,
        shortDescription: true,
        longDescription: true,
        icon: true,
        category: { select: { slug: true, name: true } },
      },
    }),
    prisma.category.findMany({
      where: { isActive: true },
      orderBy: [{ kind: "asc" }, { order: "asc" }],
      select: { id: true, slug: true, name: true, description: true, icon: true, kind: true },
    }),
    prisma.article.findMany({
      where: { status: "PUBLISHED", deletedAt: null },
      orderBy: { publishedAt: "desc" },
      take: MAX_ENTRIES_PER_TYPE,
      select: {
        id: true,
        slug: true,
        title: true,
        excerpt: true,
        category: { select: { slug: true, name: true } },
        tags: { select: { tag: { select: { name: true } } } },
      },
    }),
    prisma.page.findMany({
      where: { status: "PUBLISHED", deletedAt: null },
      orderBy: { title: "asc" },
      take: MAX_ENTRIES_PER_TYPE,
      select: { id: true, slug: true, title: true, seoDescription: true, isSystem: true },
    }),
  ]);

  const entries: SearchEntry[] = [];

  for (const calculator of calculators) {
    entries.push({
      id: calculator.id,
      type: "calculadora",
      slug: calculator.slug,
      title: calculator.name,
      description: calculator.shortDescription,
      href: `/calculadoras/${calculator.category.slug}/${calculator.slug}`,
      icon: calculator.icon,
      categoryName: calculator.category.name,
      keywords: [
        calculator.slug.replace(/-/g, " "),
        calculator.longDescription ?? "",
        withAliases(CALCULATOR_ALIASES, calculator.slug),
        withAliases(CATEGORY_ALIASES, calculator.category.slug),
        calculator.category.name,
      ].join(" "),
    });
  }

  for (const category of categories) {
    entries.push({
      id: category.id,
      type: "categoria",
      slug: category.slug,
      title: category.name,
      description: category.description ?? "",
      href:
        category.kind === "CALCULATOR"
          ? `/calculadoras/${category.slug}`
          : `/blog?categoria=${category.slug}`,
      icon: category.icon ?? undefined,
      keywords: withAliases(CATEGORY_ALIASES, category.slug),
    });
  }

  for (const article of articles) {
    const tagNames = article.tags.map((tag) => tag.tag.name);
    entries.push({
      id: article.id,
      type: "articulo",
      slug: article.slug,
      title: article.title,
      description: article.excerpt ?? "",
      href: `/blog/${article.slug}`,
      categoryName: article.category?.name,
      isGuide:
        (article.category?.slug.startsWith("guia") ?? false) ||
        tagNames.some((tag) => /^gu[ií]a/i.test(tag)),
      keywords: [article.slug.replace(/-/g, " "), tagNames.join(" ")].join(" "),
    });
  }

  for (const page of pages) {
    entries.push({
      id: page.id,
      type: "pagina",
      slug: page.slug,
      title: page.title,
      description: page.seoDescription ?? "",
      href: `/paginas/${page.slug}`,
      keywords: page.slug.replace(/-/g, " "),
    });
  }

  return entries;
}

/** Índice cacheado (1 h, tag `search:index`). */
export const getSearchIndex = unstable_cache(loadSearchIndex, ["search-index"], {
  revalidate: 3600,
  tags: ["search:index"],
});

function scoreEntry(entry: SearchEntry, foldedQuery: string, tokens: string[]): number | null {
  const title = foldText(entry.title);
  const haystack = foldText(
    `${entry.title} ${entry.description} ${entry.keywords} ${entry.categoryName ?? ""}`,
  );

  const allTokensPresent = tokens.every((token) => haystack.includes(token));
  if (!allTokensPresent) return null;

  if (title === foldedQuery) return 120;
  if (title.startsWith(foldedQuery)) return 100;

  const titleWords = title.split(" ");
  if (titleWords.some((word) => word.startsWith(foldedQuery))) return 85;
  if (title.includes(foldedQuery)) return 75;

  const keywords = foldText(entry.keywords);
  if (keywords.includes(foldedQuery)) return 65;

  if (tokens.every((token) => title.includes(token))) return 55;

  // Coincidencia parcial: al menos la primera palabra está presente.
  return tokens.some((token) => title.includes(token)) ? 40 : 25;
}

/**
 * Ranking puro (sin base de datos): coincide con todas las palabras de la
 * consulta, prioriza título sobre descripción y sinónimos. Exportado para
 * pruebas unitarias.
 */
export function rankEntries(
  entries: readonly SearchEntry[],
  query: string,
  options: { types?: readonly SearchEntryType[]; limit?: number } = {},
): SearchHit[] {
  const foldedQuery = foldText(query);
  if (foldedQuery.length === 0) return [];
  const tokens = tokenize(query);
  if (tokens.length === 0) return [];

  const allowedTypes = options.types ? new Set(options.types) : null;
  const hits: SearchHit[] = [];

  for (const entry of entries) {
    if (allowedTypes && !allowedTypes.has(entry.type)) continue;
    if (entry.isGuide === false && allowedTypes?.has("articulo") && allowedTypes.size === 1) {
      continue;
    }
    const score = scoreEntry(entry, foldedQuery, tokens);
    if (score !== null) hits.push({ ...entry, score });
  }

  hits.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.title.localeCompare(b.title, "es");
  });

  return options.limit ? hits.slice(0, options.limit) : hits;
}

/** Búsqueda sobre el índice (con caché). */
export async function searchSiteIndex(input: {
  query: string;
  types?: readonly SearchEntryType[];
  limit?: number;
}): Promise<SearchHit[]> {
  const entries = await getSearchIndex();
  return rankEntries(entries, input.query, { types: input.types, limit: input.limit });
}
