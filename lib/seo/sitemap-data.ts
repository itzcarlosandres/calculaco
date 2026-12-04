import { unstable_cache } from "next/cache";

import { prisma } from "@/lib/db";

import type {
  SitemapSeoOverride,
  SitemapSourceArticle,
  SitemapSourceCalculator,
  SitemapSourceCategory,
  SitemapSourcePage,
} from "./sitemap";

/**
 * Lectura de datos del sitemap.
 *
 * Se cachea con `unstable_cache` (Infraestructura de caché clásica del App
 * Router, porque `cacheComponents` está desactivado) durante una hora, igual
 * que el ISR de las páginas públicas. `app/sitemap.ts` se revalida con la misma
 * ventana. El tag `seo:sitemap` permite invalidar desde una Server Action con
 * `revalidateTag("seo:sitemap")` cuando se publique contenido.
 *
 * Límites de consulta: aunque el sitemap admite 50.000 URLs, el catálogo real
 * es mucho menor. Los `take` evitan arrastrar una tabla enorme si algún día
 * crece sin control.
 */

export const SITEMAP_CACHE_TAG = "seo:sitemap";
export const SITEMAP_REVALIDATE_SECONDS = 3600;

const MAX_CALCULATORS = 20_000;
const MAX_ARTICLES = 20_000;
const MAX_PAGES = 5_000;

export type SitemapSourceData = {
  categories: SitemapSourceCategory[];
  calculators: SitemapSourceCalculator[];
  articles: SitemapSourceArticle[];
  pages: SitemapSourcePage[];
  seoOverrides: SitemapSeoOverride[];
};

export function emptySitemapSourceData(): SitemapSourceData {
  return {
    categories: [],
    calculators: [],
    articles: [],
    pages: [],
    seoOverrides: [],
  };
}

async function loadSitemapSourceData(): Promise<SitemapSourceData> {
  const [categories, calculators, articles, pages, seoRows] = await Promise.all([
    prisma.category.findMany({
      where: { kind: "CALCULATOR", isActive: true },
      orderBy: [{ order: "asc" }, { slug: "asc" }],
      select: { slug: true, updatedAt: true },
    }),
    prisma.calculator.findMany({
      where: { status: "PUBLISHED", deletedAt: null },
      orderBy: [{ publishedAt: "desc" }, { updatedAt: "desc" }],
      take: MAX_CALCULATORS,
      select: {
        slug: true,
        updatedAt: true,
        publishedAt: true,
        category: { select: { slug: true } },
      },
    }),
    prisma.article.findMany({
      where: { status: "PUBLISHED", deletedAt: null },
      orderBy: [{ publishedAt: "desc" }, { updatedAt: "desc" }],
      take: MAX_ARTICLES,
      select: { slug: true, updatedAt: true, publishedAt: true },
    }),
    prisma.page.findMany({
      where: { status: "PUBLISHED", deletedAt: null },
      orderBy: [{ publishedAt: "desc" }, { updatedAt: "desc" }],
      take: MAX_PAGES,
      select: {
        slug: true,
        updatedAt: true,
        publishedAt: true,
        noindex: true,
      },
    }),
    prisma.sEOSetting.findMany({
      select: {
        scope: true,
        noindex: true,
        priority: true,
        changeFrequency: true,
      },
    }),
  ]);

  return {
    categories,
    calculators: calculators.map((calculator) => ({
      slug: calculator.slug,
      categorySlug: calculator.category.slug,
      updatedAt: calculator.updatedAt,
      publishedAt: calculator.publishedAt,
    })),
    articles,
    pages,
    seoOverrides: seoRows.map((row) => ({
      scope: row.scope,
      noindex: row.noindex,
      priority: row.priority === null ? null : Number(row.priority),
      changeFrequency: row.changeFrequency,
    })),
  };
}

export const getSitemapSourceData = unstable_cache(
  loadSitemapSourceData,
  ["seo:sitemap-source"],
  {
    revalidate: SITEMAP_REVALIDATE_SECONDS,
    tags: [SITEMAP_CACHE_TAG],
  },
);
