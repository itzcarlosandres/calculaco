import { getCalculatorBySlug } from "@/calculators/registry";
import { sha256 } from "@/lib/crypto";
import { logger } from "@/lib/logger";
import { RATE_LIMITS, rateLimit } from "@/lib/rate-limit";
import { cleanQuery, normalizeQuery } from "@/lib/search/normalize";
import type { PublicArticleSummary } from "@/repositories/content.repository";
import {
  createSearchLog,
  findPublishedArticles,
} from "@/repositories/content.repository";
import {
  findPublishedArticlesBySlugs,
  findPublishedCalculatorsBySlugs,
} from "@/repositories/search.repository";
import type { PublicCalculator } from "@/services/calculators.service";
import {
  listCategories,
  listFeaturedCalculators,
} from "@/services/calculators.service";
import { searchSiteIndex, type SearchEntry } from "@/services/search/index.service";

/**
 * Búsqueda interna del sitio.
 *
 * Pipeline: normalizar la consulta (sin tildes, minúsculas) → rankear sobre el
 * índice cacheado (título, descripción, sinónimos, categoría) → hidratar las
 * filas completas para pintar las tarjetas. Así «liquidacion», «Liquidación»,
 * «aguinaldo» o «4x1000» encuentran lo mismo.
 *
 * Cada búsqueda se registra en `SearchLog` desde un Server Action con rate limit;
 * nunca se guarda IP, correo ni dato personal.
 */

export const SEARCH_FILTERS = {
  todo: "Todo",
  calculadoras: "Calculadoras",
  articulos: "Artículos",
  guias: "Guías",
  paginas: "Páginas",
} as const;

export type SearchFilter = keyof typeof SEARCH_FILTERS;

export const MIN_QUERY_LENGTH = 2;
const RESULTS_PER_TYPE = 20;

export function parseSearchFilter(raw: string | string[] | undefined): SearchFilter {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (value && value in SEARCH_FILTERS) return value as SearchFilter;
  return "todo";
}

/** Limpia la consulta visible (sin alterar tildes ni mayúsculas). */
export function cleanSearchQuery(raw: string | string[] | undefined): string {
  const value = Array.isArray(raw) ? (raw[0] ?? "") : (raw ?? "");
  return cleanQuery(value);
}

/** Versión normalizada que se guarda en `SearchLog.normalized`. */
export function normalizeSearchQuery(raw: string): string {
  return normalizeQuery(raw);
}

export type SearchPageResult = {
  id: string;
  title: string;
  description: string;
  href: string;
};

export type SearchResults = {
  /** Consulta tal como se muestra al usuario (limpia). */
  query: string;
  normalized: string;
  filter: SearchFilter;
  calculators: PublicCalculator[];
  articles: PublicArticleSummary[];
  pages: SearchPageResult[];
  totals: { calculators: number; articles: number; pages: number; total: number };
  /** False cuando no hay consulta o es demasiado corta. */
  executed: boolean;
};

function typesForFilter(filter: SearchFilter): SearchEntry["type"][] | undefined {
  switch (filter) {
    case "calculadoras":
      return ["calculadora"];
    case "articulos":
      return ["articulo"];
    case "guias":
      return ["articulo"];
    case "paginas":
      return ["pagina"];
    default:
      return undefined;
  }
}

export async function searchSite(input: {
  q?: string | string[];
  tipo?: string | string[];
}): Promise<SearchResults> {
  const query = cleanSearchQuery(input.q);
  const filter = parseSearchFilter(input.tipo);
  const normalized = normalizeSearchQuery(query);
  const executed = query.length >= MIN_QUERY_LENGTH;
  const empty: SearchResults = {
    query,
    normalized,
    filter,
    calculators: [],
    articles: [],
    pages: [],
    totals: { calculators: 0, articles: 0, pages: 0, total: 0 },
    executed: false,
  };

  if (!executed) return empty;

  const types = typesForFilter(filter);
  const hits = await searchSiteIndex({ query, types });

  const guideOnly = filter === "guias";
  const calculatorHits = hits
    .filter((hit) => hit.type === "calculadora")
    .slice(0, RESULTS_PER_TYPE);
  const articleHits = hits
    .filter((hit) => hit.type === "articulo" && (!guideOnly || hit.isGuide))
    .slice(0, RESULTS_PER_TYPE);
  const pageHits = hits.filter((hit) => hit.type === "pagina").slice(0, RESULTS_PER_TYPE);

  const [calculatorRows, articleRows] = await Promise.all([
    findPublishedCalculatorsBySlugs(
      calculatorHits.map((hit) => hit.slug).filter((slug): slug is string => Boolean(slug)),
    ),
    findPublishedArticlesBySlugs(
      articleHits.map((hit) => hit.slug).filter((slug): slug is string => Boolean(slug)),
    ),
  ]);

  const calculatorBySlug = new Map(calculatorRows.map((row) => [row.slug, row]));
  const calculators = calculatorHits
    .map((hit) => {
      if (!hit.slug) return null;
      const row = calculatorBySlug.get(hit.slug);
      if (!row) return null;
      const definition = getCalculatorBySlug(row.slug);
      return definition ? ({ ...row, definition } satisfies PublicCalculator) : null;
    })
    .filter((row): row is PublicCalculator => row !== null);

  // Conserva el orden del ranking (la consulta `IN` no garantiza el orden).
  const articleBySlug = new Map(articleRows.map((row) => [row.slug, row]));
  const articles = articleHits
    .map((hit) => (hit.slug ? articleBySlug.get(hit.slug) : undefined))
    .filter((row): row is PublicArticleSummary => row !== undefined);

  const pages = pageHits.map((hit) => ({
    id: hit.id,
    title: hit.title,
    description: hit.description,
    href: hit.href,
  }));

  return {
    query,
    normalized,
    filter,
    calculators,
    articles,
    pages,
    totals: {
      calculators: calculators.length,
      articles: articles.length,
      pages: pages.length,
      total: calculators.length + articles.length + pages.length,
    },
    executed: true,
  };
}

/** Consultas populares y atajos para la portada del buscador y el estado vacío. */
export async function getSearchSuggestions() {
  const [featured, categories, latestArticles] = await Promise.all([
    listFeaturedCalculators(6),
    listCategories(),
    findPublishedArticles({ limit: 3 }),
  ]);

  return {
    popular: featured.map((calculator) => calculator.name),
    categories,
    latestArticles,
    calculators: featured,
  };
}

/**
 * Registra una búsqueda ejecutada. Se invoca desde el Server Action
 * `trackSearchAction`, que aporta un identificador de rate limit derivado de la
 * IP hasheada en memoria (nunca se persiste).
 */
export async function recordSearch(
  input: { query: string; normalized: string; resultsCount: number },
  rateLimitKey: string | null,
): Promise<void> {
  const key = rateLimitKey ?? sha256("search:anonimo");
  const limit = rateLimit(`search:${key}`, RATE_LIMITS.search);
  if (!limit.ok) return;

  const query = cleanQuery(input.query);
  if (query.length < MIN_QUERY_LENGTH) return;

  try {
    await createSearchLog({
      query,
      normalized: normalizeSearchQuery(input.normalized || query),
      resultsCount: Math.max(0, Math.trunc(input.resultsCount)),
    });
  } catch (error) {
    logger.warn("No se pudo registrar la búsqueda interna", {
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

export function isSearchFilter(value: string): value is SearchFilter {
  return value in SEARCH_FILTERS;
}
