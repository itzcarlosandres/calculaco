import { getCalculatorBySlug } from "@/calculators/registry";
import { sha256 } from "@/lib/crypto";
import { logger } from "@/lib/logger";
import { RATE_LIMITS, rateLimit } from "@/lib/rate-limit";
import type { PublicCalculator } from "@/services/calculators.service";
import {
  listCategories,
  listFeaturedCalculators,
} from "@/services/calculators.service";
import {
  countPublishedArticlesMatching,
  countPublishedCalculatorsMatching,
  createSearchLog,
  findPublishedArticles,
  searchPublishedArticles,
  searchPublishedCalculators,
  type PublicArticleSummary,
} from "@/repositories/content.repository";

/**
 * Búsqueda interna real sobre PostgreSQL (`contains` insensible a mayúsculas).
 *
 * - Calculadoras publicadas: nombre, descripción corta y descripción larga.
 * - Artículos publicados: título y extracto.
 * - El filtro «Guías» restringe los artículos al criterio editorial de guía.
 * - Cada búsqueda se registra en `SearchLog` desde un Server Action con rate
 *   limit; nunca se guarda IP, correo ni ningún dato personal.
 */

export const SEARCH_FILTERS = {
  todo: "Todo",
  calculadoras: "Calculadoras",
  articulos: "Artículos",
  guias: "Guías",
} as const;

export type SearchFilter = keyof typeof SEARCH_FILTERS;

export const MIN_QUERY_LENGTH = 2;
const RESULTS_PER_TYPE = 20;

export function parseSearchFilter(raw: string | string[] | undefined): SearchFilter {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (value && value in SEARCH_FILTERS) return value as SearchFilter;
  return "todo";
}

/** Limpia espacios y saltos de línea sin alterar tildes ni mayúsculas. */
export function cleanSearchQuery(raw: string | string[] | undefined): string {
  const value = Array.isArray(raw) ? (raw[0] ?? "") : (raw ?? "");
  return value.replace(/\s+/g, " ").trim().slice(0, 120);
}

/** Versión que se guarda en `SearchLog.normalized` (minúsculas, sin tildes). */
export function normalizeSearchQuery(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export type SearchResults = {
  /** Consulta tal como se muestra al usuario (limpia). */
  query: string;
  normalized: string;
  filter: SearchFilter;
  calculators: PublicCalculator[];
  articles: PublicArticleSummary[];
  totals: { calculators: number; articles: number; total: number };
  /** False cuando no hay consulta o es demasiado corta. */
  executed: boolean;
};

function withDefinition(
  row: Awaited<ReturnType<typeof searchPublishedCalculators>>[number],
): PublicCalculator | null {
  const definition = getCalculatorBySlug(row.slug);
  return definition ? { ...row, definition } : null;
}

export async function searchSite(input: {
  q?: string | string[];
  tipo?: string | string[];
}): Promise<SearchResults> {
  const query = cleanSearchQuery(input.q);
  const filter = parseSearchFilter(input.tipo);
  const normalized = normalizeSearchQuery(query);
  const executed = query.length >= MIN_QUERY_LENGTH;
  const emptyTotals = { calculators: 0, articles: 0, total: 0 };

  if (!executed) {
    return {
      query,
      normalized,
      filter,
      calculators: [],
      articles: [],
      totals: emptyTotals,
      executed: false,
    };
  }

  const includeCalculators = filter === "todo" || filter === "calculadoras";
  const includeArticles = filter !== "calculadoras";
  const guideOnly = filter === "guias";

  const [calculatorRows, calculatorCount, articleRows, articleCount] =
    await Promise.all([
      includeCalculators
        ? searchPublishedCalculators(query, RESULTS_PER_TYPE)
        : Promise.resolve([]),
      includeCalculators
        ? countPublishedCalculatorsMatching(query)
        : Promise.resolve(0),
      includeArticles
        ? searchPublishedArticles(query, { limit: RESULTS_PER_TYPE, guideOnly })
        : Promise.resolve([]),
      includeArticles
        ? countPublishedArticlesMatching(query, { guideOnly })
        : Promise.resolve(0),
    ]);

  const calculators = calculatorRows
    .map(withDefinition)
    .filter((row): row is PublicCalculator => row !== null);

  return {
    query,
    normalized,
    filter,
    calculators,
    articles: articleRows,
    totals: {
      calculators: calculatorCount,
      articles: articleCount,
      total: calculatorCount + articleCount,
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

  const query = cleanSearchQuery(input.query);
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
