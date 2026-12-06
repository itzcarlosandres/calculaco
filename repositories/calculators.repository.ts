import { prisma } from "@/lib/db";
import { buildSafeRead } from "@/lib/build-safe";

/**
 * Acceso a datos del catálogo público de calculadoras.
 *
 * El contenido (fórmulas, campos, validaciones) vive en el registro de código
 * (`calculators/registry.ts`); la base de datos guarda la ficha editorial
 * (SEO, estado, destacada, orden) y el historial de versiones.
 */

export type PublicCalculatorRow = {
  id: string;
  slug: string;
  name: string;
  shortDescription: string;
  longDescription: string | null;
  icon: string;
  engineKey: string;
  featured: boolean;
  order: number;
  seoTitle: string | null;
  seoDescription: string | null;
  contentHtml: string | null;
  lastReviewedAt: Date | null;
  publishedAt: Date | null;
  category: { id: string; slug: string; name: string; icon: string | null };
};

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

export async function findPublishedCalculators(): Promise<PublicCalculatorRow[]> {
  return buildSafeRead(
    "findPublishedCalculators",
    async () => {
  return prisma.calculator.findMany({
    where: { status: "PUBLISHED", deletedAt: null },
    orderBy: [{ category: { order: "asc" } }, { order: "asc" }, { name: "asc" }],
    select: calculatorSelect,
  });
},
    [],
  );
}

export async function findFeaturedCalculators(
  limit = 8,
): Promise<PublicCalculatorRow[]> {
  return buildSafeRead(
    "findFeaturedCalculators",
    async () => {
  return prisma.calculator.findMany({
    where: { status: "PUBLISHED", deletedAt: null, featured: true },
    orderBy: [{ order: "asc" }, { name: "asc" }],
    take: limit,
    select: calculatorSelect,
  });
},
    [],
  );
}

export async function findPublishedCalculatorBySlug(
  slug: string,
): Promise<PublicCalculatorRow | null> {
  return buildSafeRead(
    "findPublishedCalculatorBySlug",
    async () => {
  return prisma.calculator.findFirst({
    where: { slug, status: "PUBLISHED", deletedAt: null },
    select: calculatorSelect,
  });
},
    null,
  );
}

export async function findCalculatorsByCategorySlug(
  categorySlug: string,
): Promise<PublicCalculatorRow[]> {
  return buildSafeRead(
    "findCalculatorsByCategorySlug",
    async () => {
  return prisma.calculator.findMany({
    where: {
      status: "PUBLISHED",
      deletedAt: null,
      category: { slug: categorySlug, isActive: true },
    },
    orderBy: [{ order: "asc" }, { name: "asc" }],
    select: calculatorSelect,
  });
},
    [],
  );
}

export async function findCalculatorCategories() {
  return buildSafeRead(
    "findCalculatorCategories",
    async () => {
  return prisma.category.findMany({
    where: { kind: "CALCULATOR", isActive: true },
    orderBy: { order: "asc" },
    select: {
      id: true,
      slug: true,
      name: true,
      description: true,
      icon: true,
      color: true,
      seoTitle: true,
      seoDescription: true,
      _count: { select: { calculators: true } },
    },
  });
},
    [],
  );
}

export async function findPublishedCalculatorRoutes(): Promise<
  Array<{ slug: string; categorySlug: string }>
> {
  return buildSafeRead(
    "findPublishedCalculatorRoutes",
    async () => {
      const rows = await prisma.calculator.findMany({
        where: { status: "PUBLISHED", deletedAt: null },
        select: { slug: true, category: { select: { slug: true } } },
      });
      return rows.map((row) => ({ slug: row.slug, categorySlug: row.category.slug }));
    },
    [],
  );
}

/** Calculadoras publicadas relacionadas (excluye archivadas y borradas). */
export async function findRelatedPublishedCalculators(
  calculatorId: string,
): Promise<PublicCalculatorRow[]> {
  return buildSafeRead(
    "findRelatedPublishedCalculators",
    async () => {
  const rows = await prisma.calculatorRelated.findMany({
    where: {
      sourceId: calculatorId,
      target: { status: "PUBLISHED", deletedAt: null },
    },
    orderBy: { order: "asc" },
    select: { target: { select: calculatorSelect } },
  });
  return rows.map((row) => row.target);
},
    [],
  );
}
