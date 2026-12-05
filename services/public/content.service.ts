import {
  extractToc,
  estimateReadingTime,
  sanitizeContentHtml,
  withHeadingAnchors,
  type TocEntry,
} from "@/lib/sanitize";
import { refreshTrmIfStale } from "@/lib/indicators/trm";
import { siteConfig } from "@/lib/site";
import {
  listCategories,
  listFeaturedCalculators,
  listPublishedCalculators,
  type PublicCalculator,
} from "@/services/calculators.service";
import {
  countPublishedArticles,
  findActiveIndicators,
  findArticleTaxonomy,
  findEditorialCategories,
  findPublishedArticleBySlug,
  findPublishedArticleSlugs,
  findPublishedArticles,
  findPublishedPageBySlug,
  findPublishedPages,
  findPublishedPageSlugs,
  findRelatedPublishedArticles,
  type PublicArticleDetail,
  type PublicArticleSummary,
  type PublicIndicator,
  type PublicPage,
} from "@/repositories/content.repository";

/**
 * Servicio del contenido público editorial.
 *
 * Reglas:
 * - Todo el contenido proviene de PostgreSQL; no hay textos de relleno.
 * - El HTML no confiable (CMS / IA) se vuelve a sanitizar al renderizar.
 * - Los estados vacíos son explícitos: si no hay artículos o valores de
 *   indicadores, las páginas lo dicen en lugar de inventar datos.
 */

export const ARTICLES_PER_PAGE = 6;

export type ArticlePagination = {
  page: number;
  perPage: number;
  total: number;
  totalPages: number;
};

export type ArticleIndex = {
  articles: PublicArticleSummary[];
  pagination: ArticlePagination;
};

export type ArticleReference = {
  label: string;
  url: string | null;
  normativeRef: string | null;
};

export type ResolvedArticle = {
  article: PublicArticleDetail;
  /** HTML sanitizado y con `id` en los encabezados para la tabla de contenido. */
  html: string;
  toc: TocEntry[];
  readingTimeMinutes: number;
  faqs: Array<{ question: string; answer: string }>;
  references: ArticleReference[];
  related: PublicArticleSummary[];
  /** Autor registrado en el CMS (la relación es obligatoria en el esquema). */
  authorName: string;
  calculatorLinks: Array<{ slug: string; name: string; categorySlug: string }>;
};

export type HomeCategory = Awaited<ReturnType<typeof listCategories>>[number] & {
  /** Calculadoras publicadas en la categoría (no borradores ni archivadas). */
  publishedCount: number;
};

export type HomePageData = {
  featured: PublicCalculator[];
  recent: PublicCalculator[];
  categories: HomeCategory[];
  articles: PublicArticleSummary[];
  guides: PublicArticleSummary[];
  indicators: PublicIndicator[];
  totalCalculators: number;
  totalArticles: number;
};

/** URL absoluta del sitio a partir de una ruta interna. */
export function absoluteUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  return `${siteConfig.url}${path.startsWith("/") ? path : `/${path}`}`;
}

/**
 * Devuelve la URL solo si es http(s). Protege los enlaces de fuentes y
 * referencias que llegan como JSON del CMS frente a esquemas peligrosos.
 */
export function safeHttpUrl(value: unknown): string | null {
  if (typeof value !== "string" || value.trim() === "") return null;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

function parsePageNumber(value: string | string[] | undefined): number {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw) return 1;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed >= 1 ? parsed : 1;
}

export { parsePageNumber };

/**
 * Motor de listado compartido por `/blog` y `/guias`.
 *
 * Convención de paginación (SEO): la página 1 es canónica en la ruta base; las
 * páginas siguientes usan `?page=N` con canonical propio e índice habilitado
 * (el contenido paginado es enlazable y no duplica el de la página 1). Una
 * página fuera de rango no se indexa (`noindex`) y muestra un estado vacío.
 */
export async function getArticleIndex(options: {
  page?: string | string[];
  guideOnly?: boolean;
}): Promise<ArticleIndex> {
  const page = parsePageNumber(options.page);
  const total = await countPublishedArticles({ guideOnly: options.guideOnly });
  const totalPages = Math.max(1, Math.ceil(total / ARTICLES_PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const articles = await findPublishedArticles({
    limit: ARTICLES_PER_PAGE,
    offset: (safePage - 1) * ARTICLES_PER_PAGE,
    guideOnly: options.guideOnly,
  });

  return {
    articles,
    pagination: {
      page: safePage,
      perPage: ARTICLES_PER_PAGE,
      total,
      totalPages,
    },
  };
}

/** True cuando se pidió una página de listado que no existe. */
export function isOutOfRangePage(
  pagination: ArticlePagination,
  requestedPage: string | string[] | undefined,
): boolean {
  const page = parsePageNumber(requestedPage);
  return page > pagination.totalPages;
}

export function listArticleSlugs(): Promise<string[]> {
  return findPublishedArticleSlugs();
}

export function listPageSlugs(): Promise<string[]> {
  return findPublishedPageSlugs();
}

export function listEditorialCategories() {
  return findEditorialCategories();
}

export async function getArticleBySlug(slug: string): Promise<ResolvedArticle | null> {
  const article = await findPublishedArticleBySlug(slug);
  if (!article) return null;

  const sanitized = sanitizeContentHtml(article.contentHtml);
  const html = withHeadingAnchors(sanitized);
  const extractedToc = extractToc(sanitized);
  const storedToc = parseStoredToc(article.toc);
  // Se prefiere el TOC guardado solo si coincide con los encabezados reales;
  // así nunca se enlaza un ancla que ya no existe.
  const toc =
    storedToc &&
    storedToc.length === extractedToc.length &&
    storedToc.every((entry, index) => entry.id === extractedToc[index]?.id)
      ? storedToc
      : extractedToc;

  const taxonomy = await findArticleTaxonomy(article.id);
  const [related, publishedCalculators] = await Promise.all([
    findRelatedPublishedArticles({
      articleId: article.id,
      categoryId: taxonomy.categoryId,
      tagIds: taxonomy.tagIds,
      limit: 3,
    }),
    // Los enlaces de la tabla `ArticleCalculator` no traen la categoría; se
    // resuelve contra el catálogo publicado para construir la URL canónica.
    listPublishedCalculators(),
  ]);

  const bySlug = new Map(
    publishedCalculators.map((calculator) => [calculator.slug, calculator]),
  );
  const calculatorLinks = article.calculatorLinks.flatMap((link) => {
    const calculator = bySlug.get(link.calculator.slug);
    if (!calculator) return [];
    return [
      {
        slug: calculator.slug,
        name: calculator.name,
        categorySlug: calculator.category.slug,
      },
    ];
  });

  const readingTimeMinutes =
    article.readingTimeMin > 0
      ? article.readingTimeMin
      : estimateReadingTime(sanitized);

  return {
    article,
    html,
    toc,
    readingTimeMinutes,
    faqs: parseFaqs(article.faqs),
    references: parseReferences(article.references),
    related,
    authorName: article.author?.name ?? siteConfig.name,
    calculatorLinks,
  };
}

function parseStoredToc(value: unknown): TocEntry[] | null {
  if (!Array.isArray(value)) return null;

  const entries: TocEntry[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") return null;
    const candidate = item as Record<string, unknown>;
    if (
      typeof candidate.id !== "string" ||
      typeof candidate.text !== "string" ||
      (candidate.level !== 2 && candidate.level !== 3)
    ) {
      return null;
    }
    const level = candidate.level;
    entries.push({ id: candidate.id, text: candidate.text, level });
  }

  return entries.length > 0 ? entries : null;
}

export function parseFaqs(value: unknown): Array<{ question: string; answer: string }> {
  if (!Array.isArray(value)) return [];

  return value.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const candidate = item as Record<string, unknown>;
    if (typeof candidate.question !== "string" || typeof candidate.answer !== "string") {
      return [];
    }
    const question = candidate.question.trim();
    const answer = candidate.answer.trim();
    return question && answer ? [{ question, answer }] : [];
  });
}

export function parseReferences(value: unknown): ArticleReference[] {
  if (!Array.isArray(value)) return [];

  return value.flatMap((item) => {
    if (typeof item === "string") {
      const label = item.trim();
      return label ? [{ label, url: null, normativeRef: null }] : [];
    }
    if (!item || typeof item !== "object") return [];
    const candidate = item as Record<string, unknown>;
    const label =
      typeof candidate.label === "string"
        ? candidate.label.trim()
        : typeof candidate.title === "string"
          ? candidate.title.trim()
          : "";
    if (!label) return [];
    return [
      {
        label,
        url: safeHttpUrl(candidate.url),
        normativeRef:
          typeof candidate.normativeRef === "string" ? candidate.normativeRef : null,
      },
    ];
  });
}

// ---------------------------------------------------------------------------
// Páginas administrables
// ---------------------------------------------------------------------------

export function listPublicPages(): Promise<PublicPage[]> {
  return findPublishedPages();
}

export function getPublicPage(slug: string): Promise<PublicPage | null> {
  return findPublishedPageBySlug(slug);
}

// ---------------------------------------------------------------------------
// Indicadores económicos
// ---------------------------------------------------------------------------

/**
 * Indicadores para la home.
 *
 * Antes de leer, intenta refrescar la TRM si el valor guardado superó su ventana
 * de vigencia (`TRM_MAX_AGE_HOURS`, 6 h por defecto). La consulta tiene timeout
 * de 5 s y cualquier fallo se ignora: la página nunca falla ni muestra una cifra
 * inventada por no poder salir a la red. Como la home es ISR (1 h), el refresco
 * ocurre como máximo una vez por revalidación.
 */
export async function listPublicIndicators(): Promise<PublicIndicator[]> {
  try {
    await refreshTrmIfStale();
  } catch {
    // Se conserva el último valor verificado.
  }

  return findActiveIndicators();
}

/** Conteos reales del sitio para páginas institucionales (sin cifras inventadas). */
export async function getSiteStats(): Promise<{
  calculators: number;
  categories: number;
  articles: number;
  pages: number;
}> {
  const [calculators, categories, articles, pages] = await Promise.all([
    listPublishedCalculators(),
    listCategories(),
    countPublishedArticles(),
    findPublishedPages(),
  ]);

  return {
    calculators: calculators.length,
    categories: categories.length,
    articles,
    pages: pages.length,
  };
}

// ---------------------------------------------------------------------------
// Home
// ---------------------------------------------------------------------------

/**
 * Datos de la portada. Las "más populares" son las calculadoras marcadas como
 * destacadas en base de datos (con relleno del catálogo si hay menos de las
 * pedidas); las "recientes" se ordenan por fecha real de publicación.
 */
export async function getHomePageData(): Promise<HomePageData> {
  const [featured, all, categories, articles, guides, indicators, totalArticles] =
    await Promise.all([
      listFeaturedCalculators(6),
      listPublishedCalculators(),
      listCategories(),
      findPublishedArticles({ limit: 3 }),
      findPublishedArticles({ limit: 3, guideOnly: true }),
      findActiveIndicators(),
      countPublishedArticles(),
    ]);

  const recent = [...all]
    .filter((calculator) => calculator.publishedAt !== null)
    .sort(
      (a, b) =>
        (b.publishedAt?.getTime() ?? 0) - (a.publishedAt?.getTime() ?? 0),
    )
    .slice(0, 6);

  const categoriesWithCounts: HomeCategory[] = categories.map((category) => ({
    ...category,
    publishedCount: all.filter(
      (calculator) => calculator.category.slug === category.slug,
    ).length,
  }));

  return {
    featured,
    recent,
    categories: categoriesWithCounts,
    articles,
    guides,
    indicators,
    totalCalculators: all.length,
    totalArticles,
  };
}
