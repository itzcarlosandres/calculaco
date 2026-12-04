import { prisma } from "@/lib/db";

/** Consultas de categorías (catálogo y blog) para el panel. */

export type AdminCategoryRow = {
  id: string;
  name: string;
  slug: string;
  kind: string;
  order: number;
  isActive: boolean;
  icon: string | null;
  calculators: number;
  articles: number;
  updatedAt: Date;
};

export async function listAdminCategories(): Promise<AdminCategoryRow[]> {
  const rows = await prisma.category.findMany({
    orderBy: [{ kind: "asc" }, { order: "asc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      slug: true,
      kind: true,
      order: true,
      isActive: true,
      icon: true,
      updatedAt: true,
      _count: { select: { calculators: true, articles: true } },
    },
  });

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    slug: row.slug,
    kind: row.kind,
    order: row.order,
    isActive: row.isActive,
    icon: row.icon,
    calculators: row._count.calculators,
    articles: row._count.articles,
    updatedAt: row.updatedAt,
  }));
}

export type AdminCategoryDetail = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  icon: string | null;
  color: string | null;
  kind: string;
  order: number;
  isActive: boolean;
  seoTitle: string | null;
  seoDescription: string | null;
  updatedAt: Date;
  calculatorCount: number;
  articleCount: number;
};

export async function getAdminCategory(id: string): Promise<AdminCategoryDetail | null> {
  const row = await prisma.category.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      slug: true,
      description: true,
      icon: true,
      color: true,
      kind: true,
      order: true,
      isActive: true,
      seoTitle: true,
      seoDescription: true,
      updatedAt: true,
      _count: { select: { calculators: true, articles: true } },
    },
  });

  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    icon: row.icon,
    color: row.color,
    kind: row.kind,
    order: row.order,
    isActive: row.isActive,
    seoTitle: row.seoTitle,
    seoDescription: row.seoDescription,
    updatedAt: row.updatedAt,
    calculatorCount: row._count.calculators,
    articleCount: row._count.articles,
  };
}

export async function isCategorySlugTaken(
  slug: string,
  exceptId?: string,
): Promise<boolean> {
  const row = await prisma.category.findFirst({
    where: { slug, ...(exceptId ? { id: { not: exceptId } } : {}) },
    select: { id: true },
  });
  return row !== null;
}
