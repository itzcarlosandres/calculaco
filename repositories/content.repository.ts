import type { Prisma } from "@prisma/client";
import { buildSafeRead } from "@/lib/build-safe";

import { prisma } from "@/lib/db";
import type { PublicCalculatorRow } from "@/repositories/calculators.repository";

/**
 * Acceso a datos del contenido público (blog, guías, páginas institucionales,
 * indicadores, búsqueda y formulario de contacto).
 *
 * Reglas:
 * - Solo se leen registros publicados y no borrados; el panel administrativo
 *   tiene su propio repositorio (`content-admin.repository.ts`).
 * - El HTML no se transforma aquí: la sanitización es responsabilidad de
 *   `lib/sanitize.ts` al renderizar.
 */

// ---------------------------------------------------------------------------
// Tipos públicos
// ---------------------------------------------------------------------------

export type PublicArticleTaxonomyItem = {
  id: string;
  slug: string;
  name: string;
};

export type PublicArticleSummary = {
  id: string;
  slug: string;
  title: string;
  excerpt: string | null;
  publishedAt: Date | null;
  readingTimeMin: number;
  category: PublicArticleTaxonomyItem | null;
  tags: PublicArticleTaxonomyItem[];
};

export type PublicArticleDetail = PublicArticleSummary & {
  contentHtml: string;
  toc: unknown;
  faqs: unknown;
  references: unknown;
  seoTitle: string | null;
  seoDescription: string | null;
  canonicalUrl: string | null;
  ogImage: string | null;
  updatedAt: Date;
  author: { id: string; name: string } | null;
  featuredMedia: {
    id: string;
    filename: string;
    mimeType: string;
    altText: string | null;
    width: number | null;
    height: number | null;
  } | null;
  calculatorLinks: Array<{
    order: number;
    calculator: {
      id: string;
      slug: string;
      name: string;
      shortDescription: string;
      icon: string;
    };
  }>;
};

export type PublicPage = {
  id: string;
  slug: string;
  title: string;
  contentHtml: string;
  seoTitle: string | null;
  seoDescription: string | null;
  noindex: boolean;
  isSystem: boolean;
  publishedAt: Date | null;
  updatedAt: Date;
};

export type PublicIndicator = {
  id: string;
  key: string;
  name: string;
  unit: string;
  description: string | null;
  sourceName: string;
  sourceUrl: string | null;
  latestValue: {
    value: string | null;
    periodLabel: string;
    validFrom: Date | null;
    sourceUrl: string | null;
  } | null;
};

export type ContactMessageInput = {
  type: "CONTACT" | "SUGGESTION" | "ERROR_REPORT" | "DATA_CORRECTION";
  name: string;
  email: string;
  subject: string | null;
  message: string;
  ipHash: string | null;
};

// ---------------------------------------------------------------------------
// Artículos
// ---------------------------------------------------------------------------

const TAXONOMY_SELECT = {
  tag: { select: { id: true, slug: true, name: true } },
} satisfies Prisma.ArticleTagInclude;

const PUBLIC_ARTICLE_SELECT = {
  id: true,
  slug: true,
  title: true,
  excerpt: true,
  publishedAt: true,
  readingTimeMin: true,
  category: { select: { id: true, slug: true, name: true } },
  tags: { select: TAXONOMY_SELECT },
} satisfies Prisma.ArticleSelect;

export const PUBLIC_ARTICLE_WHERE: Prisma.ArticleWhereInput = {
  status: "PUBLISHED",
  deletedAt: null,
  publishedAt: { not: null },
};

/**
 * Criterio editorial de «guía»: artículos de una categoría de guías o etiquetados
 * como guía. Se centraliza aquí para que `/blog` y `/guias` compartan la regla.
 */
export function guideArticleWhere(): Prisma.ArticleWhereInput {
  return {
    OR: [
      { category: { slug: { startsWith: "guia" } } },
      { tags: { some: { tag: { slug: "guia" } } } },
    ],
  };
}

function publishedArticleWhere(options: { guideOnly?: boolean }): Prisma.ArticleWhereInput {
  if (!options.guideOnly) return PUBLIC_ARTICLE_WHERE;
  return { AND: [PUBLIC_ARTICLE_WHERE, guideArticleWhere()] };
}

function mapSummary(
  row: Prisma.ArticleGetPayload<{ select: typeof PUBLIC_ARTICLE_SELECT }>,
): PublicArticleSummary {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    excerpt: row.excerpt,
    publishedAt: row.publishedAt,
    readingTimeMin: row.readingTimeMin,
    category: row.category,
    tags: row.tags.map((entry) => entry.tag),
  };
}

export async function countPublishedArticles(
  options: { guideOnly?: boolean } = {},
): Promise<number> {
  return buildSafeRead(
    "countPublishedArticles",
    async () => {
  return prisma.article.count({ where: publishedArticleWhere(options) });
},
    0,
  );
}

export async function findPublishedArticles(input: {
  limit: number;
  offset?: number;
  guideOnly?: boolean;
}): Promise<PublicArticleSummary[]> {
  return buildSafeRead(
    "findPublishedArticles",
    async () => {
  const rows = await prisma.article.findMany({
    where: publishedArticleWhere({ guideOnly: input.guideOnly }),
    select: PUBLIC_ARTICLE_SELECT,
    orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
    take: Math.max(0, Math.min(input.limit, 100)),
    skip: Math.max(0, input.offset ?? 0),
  });
  return rows.map(mapSummary);
},
    [],
  );
}

function articleSearchWhere(
  query: string,
  options: { guideOnly?: boolean },
): Prisma.ArticleWhereInput {
  return {
    AND: [
      publishedArticleWhere({ guideOnly: options.guideOnly }),
      {
        OR: [
          { title: { contains: query, mode: "insensitive" } },
          { excerpt: { contains: query, mode: "insensitive" } },
        ],
      },
    ],
  };
}

export async function searchPublishedArticles(
  query: string,
  options: { limit: number; guideOnly?: boolean },
): Promise<PublicArticleSummary[]> {
  return buildSafeRead(
    "searchPublishedArticles",
    async () => {
  const trimmed = query.trim();
  if (trimmed === "") return [];
  const rows = await prisma.article.findMany({
    where: articleSearchWhere(trimmed, options),
    select: PUBLIC_ARTICLE_SELECT,
    orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
    take: Math.max(0, Math.min(options.limit, 100)),
  });
  return rows.map(mapSummary);
},
    [],
  );
}

export async function countPublishedArticlesMatching(
  query: string,
  options: { guideOnly?: boolean } = {},
): Promise<number> {
  return buildSafeRead(
    "countPublishedArticlesMatching",
    async () => {
  const trimmed = query.trim();
  if (trimmed === "") return 0;
  return prisma.article.count({ where: articleSearchWhere(trimmed, options) });
},
    0,
  );
}

export async function findPublishedArticleSlugs(): Promise<string[]> {
  return buildSafeRead(
    "findPublishedArticleSlugs",
    async () => {
  const rows = await prisma.article.findMany({
    where: PUBLIC_ARTICLE_WHERE,
    select: { slug: true },
    orderBy: { publishedAt: "desc" },
  });
  return rows.map((row) => row.slug);
},
    [],
  );
}

export async function findPublishedArticleBySlug(
  slug: string,
): Promise<PublicArticleDetail | null> {
  return buildSafeRead(
    "findPublishedArticleBySlug",
    async () => {
  const row = await prisma.article.findFirst({
    where: { ...PUBLIC_ARTICLE_WHERE, slug },
    select: {
      ...PUBLIC_ARTICLE_SELECT,
      contentHtml: true,
      toc: true,
      faqs: true,
      references: true,
      seoTitle: true,
      seoDescription: true,
      canonicalUrl: true,
      ogImage: true,
      updatedAt: true,
      author: { select: { id: true, name: true } },
      featuredMedia: {
        select: {
          id: true,
          filename: true,
          mimeType: true,
          altText: true,
          width: true,
          height: true,
        },
      },
      calculatorLinks: {
        orderBy: { order: "asc" },
        select: {
          order: true,
          calculator: {
            select: {
              id: true,
              slug: true,
              name: true,
              shortDescription: true,
              icon: true,
            },
          },
        },
      },
    },
  });
  if (!row) return null;

  return {
    ...mapSummary(row),
    contentHtml: row.contentHtml,
    toc: row.toc,
    faqs: row.faqs,
    references: row.references,
    seoTitle: row.seoTitle,
    seoDescription: row.seoDescription,
    canonicalUrl: row.canonicalUrl,
    ogImage: row.ogImage,
    updatedAt: row.updatedAt,
    author: row.author,
    featuredMedia: row.featuredMedia,
    calculatorLinks: row.calculatorLinks,
  };
},
    null,
  );
}

export async function findArticleTaxonomy(
  articleId: string,
): Promise<{ categoryId: string | null; tagIds: string[] }> {
  return buildSafeRead(
    "findArticleTaxonomy",
    async () => {
      const row = await prisma.article.findUnique({
        where: { id: articleId },
        select: {
          categoryId: true,
          tags: { select: { tagId: true } },
        },
      });
      return {
        categoryId: row?.categoryId ?? null,
        tagIds: (row?.tags ?? []).map((entry) => entry.tagId),
      };
    },
    { categoryId: null, tagIds: [] },
  );
}

/** Artículos publicados relacionados: misma categoría o etiquetas compartidas. */
export async function findRelatedPublishedArticles(input: {
  articleId: string;
  categoryId: string | null;
  tagIds: readonly string[];
  limit: number;
}): Promise<PublicArticleSummary[]> {
  return buildSafeRead(
    "findRelatedPublishedArticles",
    async () => {
  const relatedFilters: Prisma.ArticleWhereInput[] = [];
  if (input.categoryId) relatedFilters.push({ categoryId: input.categoryId });
  if (input.tagIds.length > 0) {
    relatedFilters.push({ tags: { some: { tagId: { in: [...input.tagIds] } } } });
  }
  if (relatedFilters.length === 0) return [];

  const rows = await prisma.article.findMany({
    where: {
      AND: [
        PUBLIC_ARTICLE_WHERE,
        { id: { not: input.articleId } },
        { OR: relatedFilters },
      ],
    },
    select: PUBLIC_ARTICLE_SELECT,
    orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
    take: Math.max(1, Math.min(input.limit, 12)),
  });
  return rows.map(mapSummary);
},
    [],
  );
}

/** Categorías de blog con su número de artículos publicados (para filtros). */
export async function findEditorialCategories(): Promise<
  Array<PublicArticleTaxonomyItem & { description: string | null; articleCount: number }>
> {
  return buildSafeRead(
    "findEditorialCategories",
    async () => {
      const rows = await prisma.category.findMany({
        where: { kind: "BLOG", isActive: true },
        select: {
          id: true,
          slug: true,
          name: true,
          description: true,
          _count: {
            select: {
              articles: {
                where: { status: "PUBLISHED", deletedAt: null, publishedAt: { not: null } },
              },
            },
          },
        },
        orderBy: [{ order: "asc" }, { name: "asc" }],
      });
      return rows.map((row) => ({
        id: row.id,
        slug: row.slug,
        name: row.name,
        description: row.description,
        articleCount: row._count.articles,
      }));
    },
    [],
  );
}

// ---------------------------------------------------------------------------
// Páginas institucionales
// ---------------------------------------------------------------------------

const PUBLIC_PAGE_SELECT = {
  id: true,
  slug: true,
  title: true,
  contentHtml: true,
  seoTitle: true,
  seoDescription: true,
  noindex: true,
  isSystem: true,
  publishedAt: true,
  updatedAt: true,
} satisfies Prisma.PageSelect;

const PUBLIC_PAGE_WHERE: Prisma.PageWhereInput = {
  status: "PUBLISHED",
  deletedAt: null,
};

export async function findPublishedPages(): Promise<PublicPage[]> {
  return buildSafeRead(
    "findPublishedPages",
    async () => {
  return prisma.page.findMany({
    where: PUBLIC_PAGE_WHERE,
    select: PUBLIC_PAGE_SELECT,
    orderBy: { title: "asc" },
  });
},
    [],
  );
}

export async function findPublishedPageBySlug(
  slug: string,
): Promise<PublicPage | null> {
  return buildSafeRead(
    "findPublishedPageBySlug",
    async () => {
  return prisma.page.findFirst({
    where: { ...PUBLIC_PAGE_WHERE, slug },
    select: PUBLIC_PAGE_SELECT,
  });
},
    null,
  );
}

export async function findPublishedPageSlugs(): Promise<string[]> {
  return buildSafeRead(
    "findPublishedPageSlugs",
    async () => {
  const rows = await prisma.page.findMany({
    where: PUBLIC_PAGE_WHERE,
    select: { slug: true },
  });
  return rows.map((row) => row.slug);
},
    [],
  );
}

// ---------------------------------------------------------------------------
// Indicadores económicos
// ---------------------------------------------------------------------------

export async function findActiveIndicators(): Promise<PublicIndicator[]> {
  return buildSafeRead(
    "findActiveIndicators",
    async () => {
  const rows = await prisma.economicIndicator.findMany({
    where: { isActive: true },
    select: {
      id: true,
      key: true,
      name: true,
      unit: true,
      description: true,
      sourceName: true,
      sourceUrl: true,
      values: {
        orderBy: { validFrom: "desc" },
        take: 1,
        select: {
          value: true,
          periodLabel: true,
          validFrom: true,
          sourceUrl: true,
        },
      },
    },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });

  return rows.map((row) => {
    const latest = row.values[0];
    return {
      id: row.id,
      key: row.key,
      name: row.name,
      unit: row.unit,
      description: row.description,
      sourceName: row.sourceName,
      sourceUrl: row.sourceUrl,
      latestValue: latest
        ? {
            value: latest.value === null ? null : latest.value.toString(),
            periodLabel: latest.periodLabel,
            validFrom: latest.validFrom,
            sourceUrl: latest.sourceUrl,
          }
        : null,
    };
  });
},
    [],
  );
}

// ---------------------------------------------------------------------------
// Búsqueda de calculadoras (mismo contrato que el catálogo público)
// ---------------------------------------------------------------------------

const PUBLIC_CALCULATOR_SELECT = {
  id: true,
  slug: true,
  name: true,
  shortDescription: true,
  longDescription: true,
  icon: true,
  engineKey: true,
  featured: true,
  order: true,
  seoTitle: true,
  seoDescription: true,
  contentHtml: true,
  lastReviewedAt: true,
  publishedAt: true,
  category: { select: { id: true, slug: true, name: true, icon: true } },
} as const;

function calculatorSearchWhere(query: string): Prisma.CalculatorWhereInput {
  return {
    status: "PUBLISHED",
    deletedAt: null,
    OR: [
      { name: { contains: query, mode: "insensitive" } },
      { shortDescription: { contains: query, mode: "insensitive" } },
      { longDescription: { contains: query, mode: "insensitive" } },
    ],
  };
}

export async function searchPublishedCalculators(
  query: string,
  limit = 20,
): Promise<PublicCalculatorRow[]> {
  return buildSafeRead(
    "searchPublishedCalculators",
    async () => {
  const trimmed = query.trim();
  if (trimmed === "") return [];
  return prisma.calculator.findMany({
    where: calculatorSearchWhere(trimmed),
    select: PUBLIC_CALCULATOR_SELECT,
    orderBy: [{ order: "asc" }, { name: "asc" }],
    take: Math.max(0, Math.min(limit, 100)),
  });
},
    [],
  );
}

export async function countPublishedCalculatorsMatching(
  query: string,
): Promise<number> {
  return buildSafeRead(
    "countPublishedCalculatorsMatching",
    async () => {
  const trimmed = query.trim();
  if (trimmed === "") return 0;
  return prisma.calculator.count({ where: calculatorSearchWhere(trimmed) });
},
    0,
  );
}

// ---------------------------------------------------------------------------
// Búsquedas y contacto
// ---------------------------------------------------------------------------

/**
 * Registra una consulta ejecutada en `SearchLog`.
 * Nunca guarda IP, correo ni datos personales: solo el término y el conteo.
 */
export async function createSearchLog(input: {
  query: string;
  normalized: string;
  resultsCount: number;
}): Promise<void> {
  await prisma.searchLog.create({
    data: {
      query: input.query.slice(0, 200),
      normalized: input.normalized.slice(0, 200),
      resultsCount: Math.max(0, Math.trunc(input.resultsCount)),
    },
  });
}

/** Persiste un mensaje del formulario público de contacto. */
export async function createContactMessage(
  input: ContactMessageInput,
): Promise<void> {
  await prisma.contactMessage.create({
    data: {
      type: input.type,
      name: input.name.slice(0, 120),
      email: input.email.slice(0, 200),
      subject: input.subject ? input.subject.slice(0, 160) : null,
      message: input.message.slice(0, 5000),
      ipHash: input.ipHash ?? null,
    },
  });
}
