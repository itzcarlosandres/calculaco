import type { MetadataRoute } from "next";

import { isExcludedPath, joinSiteUrl, normalizePathname } from "./urls";

/**
 * Construcción pura del sitemap a partir de datos ya publicados.
 *
 * El sitemap incluye únicamente:
 * - páginas estáticas públicas (home, índices y contacto);
 * - categorías activas de calculadoras;
 * - calculadoras y artículos con estado `PUBLISHED` y sin borrado lógico;
 * - páginas del CMS publicadas y con `noindex = false`.
 *
 * Exclusiones adicionales: rutas de panel/API/autenticación/búsqueda
 * (`isExcludedPath`), `SEOSetting.noindex` por ruta y el límite de URLs del
 * protocolo. Las fechas `lastModified` provienen de `updatedAt`/`publishedAt`
 * reales, nunca de `new Date()`.
 */

export type SitemapChangeFrequency = NonNullable<
  MetadataRoute.Sitemap[number]["changeFrequency"]
>;

const CHANGE_FREQUENCIES: readonly SitemapChangeFrequency[] = [
  "always",
  "hourly",
  "daily",
  "weekly",
  "monthly",
  "yearly",
  "never",
];

export function isSitemapChangeFrequency(
  value: unknown,
): value is SitemapChangeFrequency {
  return (
    typeof value === "string" &&
    (CHANGE_FREQUENCIES as readonly string[]).includes(value)
  );
}

/** Límite prudente: el protocolo admite 50.000 y se reserva margen. */
export const MAX_SITEMAP_URLS = 45_000;

export type SitemapSourceCategory = {
  slug: string;
  updatedAt: Date;
};

export type SitemapSourceCalculator = {
  slug: string;
  categorySlug: string;
  updatedAt: Date;
  publishedAt: Date | null;
};

export type SitemapSourceArticle = {
  slug: string;
  updatedAt: Date;
  publishedAt: Date | null;
};

export type SitemapSourcePage = {
  slug: string;
  updatedAt: Date;
  publishedAt: Date | null;
  noindex: boolean;
};

/** Fila de `SEOSetting` que ajusta prioridad/frecuencia o excluye una ruta. */
export type SitemapSeoOverride = {
  scope: string;
  noindex?: boolean;
  priority?: number | null;
  changeFrequency?: string | null;
};

export type SitemapBuildInput = {
  /** Origen absoluto sin barra final (p. ej. `https://calculaco.co`). */
  baseUrl: string;
  categories: readonly SitemapSourceCategory[];
  calculators: readonly SitemapSourceCalculator[];
  articles: readonly SitemapSourceArticle[];
  pages: readonly SitemapSourcePage[];
  seoOverrides?: readonly SitemapSeoOverride[];
};

export type SitemapBuildOptions = {
  /** Solo para pruebas: permite verificar el recorte sin 45.000 filas. */
  maxUrls?: number;
};

function latestDate(dates: ReadonlyArray<Date | null | undefined>): Date | undefined {
  let latest: Date | undefined;
  for (const date of dates) {
    if (!(date instanceof Date) || Number.isNaN(date.getTime())) continue;
    if (!latest || date.getTime() > latest.getTime()) latest = date;
  }
  return latest;
}

function contentDate(
  updatedAt: Date | null | undefined,
  publishedAt: Date | null | undefined,
): Date | undefined {
  return latestDate([updatedAt, publishedAt]);
}

function clampPriority(value: number): number {
  if (!Number.isFinite(value)) return 0.5;
  return Math.min(1, Math.max(0, Math.round(value * 10) / 10));
}

function overrideScopeKey(scope: string): string | null {
  const trimmed = scope.trim();
  if (!trimmed) return null;
  if (trimmed === "site" || trimmed === "home") return "/";
  return normalizePathname(trimmed);
}

/**
 * Devuelve las entradas del sitemap ordenadas por importancia editorial
 * (estáticas primero). `baseUrl` se inyecta para poder probar con un dominio
 * cualquiera sin depender de variables de entorno.
 */
export function buildSitemapEntries(
  input: SitemapBuildInput,
  options: SitemapBuildOptions = {},
): MetadataRoute.Sitemap {
  const baseUrl = input.baseUrl.replace(/\/+$/, "");
  const maxUrls = options.maxUrls ?? MAX_SITEMAP_URLS;

  const overrides = new Map<string, SitemapSeoOverride>();
  for (const override of input.seoOverrides ?? []) {
    const key = overrideScopeKey(override.scope);
    if (key) overrides.set(key, override);
  }

  const entries: MetadataRoute.Sitemap = [];
  const seen = new Set<string>();

  function add(
    path: string,
    lastModified: Date | undefined,
    changeFrequency: SitemapChangeFrequency,
    priority: number,
  ): void {
    const normalizedPath = normalizePathname(path);
    if (isExcludedPath(normalizedPath)) return;

    const override = overrides.get(normalizedPath);
    if (override?.noindex) return;

    const url = joinSiteUrl(baseUrl, normalizedPath);
    if (seen.has(url)) return;
    if (entries.length >= maxUrls) return;
    seen.add(url);

    const effectiveFrequency = isSitemapChangeFrequency(override?.changeFrequency)
      ? override.changeFrequency
      : changeFrequency;
    const effectivePriority =
      typeof override?.priority === "number" && Number.isFinite(override.priority)
        ? clampPriority(override.priority)
        : clampPriority(priority);

    entries.push({
      url,
      ...(lastModified ? { lastModified } : {}),
      changeFrequency: effectiveFrequency,
      priority: effectivePriority,
    });
  }

  const calculatorDates = input.calculators.map((calculator) =>
    contentDate(calculator.updatedAt, calculator.publishedAt),
  );
  const articleDates = input.articles.map((article) =>
    contentDate(article.updatedAt, article.publishedAt),
  );
  const pageDates = input.pages
    .filter((page) => !page.noindex)
    .map((page) => contentDate(page.updatedAt, page.publishedAt));
  const categoryDates = input.categories.map((category) => category.updatedAt);

  const latestContent = latestDate([
    ...categoryDates,
    ...calculatorDates,
    ...articleDates,
    ...pageDates,
  ]);

  // 1. Rutas estáticas públicas. `/contacto` es una ruta propia del shell
  //    público (no una página del CMS) y está enlazada desde el pie.
  add("/", latestContent, "weekly", 1);
  add("/calculadoras", latestDate(calculatorDates), "weekly", 0.9);
  add("/categorias", latestDate(categoryDates), "weekly", 0.7);
  add("/blog", latestDate(articleDates), "weekly", 0.8);
  add("/guias", latestContent, "weekly", 0.7);
  add("/contacto", undefined, "yearly", 0.4);

  // 2. Categorías publicadas de calculadoras.
  for (const category of input.categories) {
    add(
      `/calculadoras/${category.slug}`,
      category.updatedAt,
      "weekly",
      0.8,
    );
  }

  // 3. Calculadoras publicadas.
  for (const calculator of input.calculators) {
    add(
      `/calculadoras/${calculator.categorySlug}/${calculator.slug}`,
      contentDate(calculator.updatedAt, calculator.publishedAt),
      "monthly",
      0.8,
    );
  }

  // 4. Artículos publicados.
  for (const article of input.articles) {
    add(
      `/blog/${article.slug}`,
      contentDate(article.updatedAt, article.publishedAt),
      "monthly",
      0.7,
    );
  }

  // 5. Páginas institucionales/legales publicadas y no excluidas.
  for (const page of input.pages) {
    if (page.noindex) continue;
    add(
      `/paginas/${page.slug}`,
      contentDate(page.updatedAt, page.publishedAt),
      "yearly",
      0.5,
    );
  }

  return entries;
}
