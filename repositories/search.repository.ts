import { prisma } from "@/lib/db";
import type { PublicArticleSummary } from "@/repositories/content.repository";
import type { PublicCalculatorRow } from "@/repositories/calculators.repository";

/**
 * Hidratación de resultados de búsqueda.
 *
 * El índice de búsqueda trabaja con datos mínimos (título, descripción, URL).
 * Para pintar las tarjetas se recuperan las filas completas de los slugs
 * seleccionados, solo de contenido publicado.
 */

const calculatorSelect = {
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

export async function findPublishedCalculatorsBySlugs(
  slugs: readonly string[],
): Promise<PublicCalculatorRow[]> {
  if (slugs.length === 0) return [];
  return prisma.calculator.findMany({
    where: { slug: { in: [...slugs] }, status: "PUBLISHED", deletedAt: null },
    select: calculatorSelect,
  });
}

/** Artículos publicados en el mismo formato que usan las tarjetas del sitio. */
export async function findPublishedArticlesBySlugs(
  slugs: readonly string[],
): Promise<PublicArticleSummary[]> {
  if (slugs.length === 0) return [];

  const rows = await prisma.article.findMany({
    where: { slug: { in: [...slugs] }, status: "PUBLISHED", deletedAt: null },
    select: {
      id: true,
      slug: true,
      title: true,
      excerpt: true,
      publishedAt: true,
      readingTimeMin: true,
      category: { select: { id: true, name: true, slug: true } },
      tags: {
        select: { tag: { select: { id: true, name: true, slug: true } } },
        orderBy: { tag: { name: "asc" } },
      },
    },
  });

  return rows.map((row) => ({
    id: row.id,
    slug: row.slug,
    title: row.title,
    excerpt: row.excerpt,
    publishedAt: row.publishedAt,
    readingTimeMin: row.readingTimeMin,
    category: row.category
      ? { id: row.category.id, name: row.category.name, slug: row.category.slug }
      : null,
    tags: row.tags.map((entry) => ({
      id: entry.tag.id,
      name: entry.tag.name,
      slug: entry.tag.slug,
    })),
  }));
}
