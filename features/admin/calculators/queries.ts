import type { Prisma } from "@prisma/client";

import { ALL_CALCULATORS, getCalculatorByEngineKey } from "@/calculators/registry";
import { prisma } from "@/lib/db";

/**
 * Consultas del CRUD de calculadoras para el panel.
 *
 * La ficha editorial vive en base de datos; los motores en el registro de
 * código. Aquí solo se leen datos; las mutaciones están en `actions.ts`.
 */

export const CALCULATORS_PAGE_SIZE = 20;

export type AdminCalculatorListRow = {
  id: string;
  name: string;
  slug: string;
  status: string;
  featured: boolean;
  order: number;
  updatedAt: Date;
  publishedAt: Date | null;
  category: { id: string; name: string; slug: string };
  versionCount: number;
};

export type AdminCalculatorFilters = {
  search?: string;
  categoryId?: string;
  status?: string;
  page?: number;
};

export type AdminCalculatorListResult = {
  rows: AdminCalculatorListRow[];
  total: number;
  page: number;
  pageSize: number;
};

/** Opciones del registro de motores para el formulario. */
export type EngineOption = {
  engineKey: string;
  name: string;
  slug: string;
  category: string;
};

export function listEngineOptions(): EngineOption[] {
  return ALL_CALCULATORS.map((calculator) => ({
    engineKey: calculator.engineKey,
    name: calculator.name,
    slug: calculator.slug,
    category: calculator.category,
  })).sort((a, b) => a.name.localeCompare(b.name, "es"));
}

/** Nombre del motor registrado (para mostrar en listados si falta el registro). */
export function engineName(engineKey: string): string | null {
  return getCalculatorByEngineKey(engineKey)?.name ?? null;
}

export async function listAdminCalculators(
  filters: AdminCalculatorFilters = {},
): Promise<AdminCalculatorListResult> {
  const page = Math.max(1, filters.page ?? 1);
  const search = (filters.search ?? "").trim();
  const status =
    filters.status === "DRAFT" ||
    filters.status === "PUBLISHED" ||
    filters.status === "ARCHIVED"
      ? filters.status
      : undefined;

  const where: Prisma.CalculatorWhereInput = {
    deletedAt: null,
    ...(status ? { status } : {}),
    ...(filters.categoryId ? { categoryId: filters.categoryId } : {}),
    ...(search
      ? {
          OR: [
            { name: { contains: search, mode: "insensitive" } },
            { slug: { contains: search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [rows, total] = await Promise.all([
    prisma.calculator.findMany({
      where,
      orderBy: [{ category: { order: "asc" } }, { order: "asc" }, { name: "asc" }],
      skip: (page - 1) * CALCULATORS_PAGE_SIZE,
      take: CALCULATORS_PAGE_SIZE,
      select: {
        id: true,
        name: true,
        slug: true,
        status: true,
        featured: true,
        order: true,
        updatedAt: true,
        publishedAt: true,
        category: { select: { id: true, name: true, slug: true } },
        _count: { select: { versions: true } },
      },
    }),
    prisma.calculator.count({ where }),
  ]);

  return {
    rows: rows.map((row) => ({
      id: row.id,
      name: row.name,
      slug: row.slug,
      status: row.status,
      featured: row.featured,
      order: row.order,
      updatedAt: row.updatedAt,
      publishedAt: row.publishedAt,
      category: row.category,
      versionCount: row._count.versions,
    })),
    total,
    page,
    pageSize: CALCULATORS_PAGE_SIZE,
  };
}

export type AdminCalculatorDetail = {
  id: string;
  name: string;
  slug: string;
  categoryId: string;
  category: { id: string; name: string; slug: string };
  engineKey: string;
  shortDescription: string;
  longDescription: string | null;
  icon: string;
  status: string;
  featured: boolean;
  order: number;
  seoTitle: string | null;
  seoDescription: string | null;
  contentHtml: string | null;
  adExcluded: boolean;
  publishedAt: Date | null;
  updatedAt: Date;
  relatedIds: string[];
  versions: Array<{
    id: string;
    version: number;
    changedBy: string | null;
    changeNote: string | null;
    createdAt: Date;
  }>;
};

export async function getAdminCalculator(id: string): Promise<AdminCalculatorDetail | null> {
  const row = await prisma.calculator.findFirst({
    where: { id, deletedAt: null },
    include: {
      category: { select: { id: true, name: true, slug: true } },
      relatedFrom: { select: { targetId: true }, orderBy: { order: "asc" } },
      versions: {
        orderBy: { version: "desc" },
        take: 10,
        select: {
          id: true,
          version: true,
          changedBy: true,
          changeNote: true,
          createdAt: true,
        },
      },
    },
  });

  if (!row) return null;

  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    categoryId: row.categoryId,
    category: row.category,
    engineKey: row.engineKey,
    shortDescription: row.shortDescription,
    longDescription: row.longDescription,
    icon: row.icon,
    status: row.status,
    featured: row.featured,
    order: row.order,
    seoTitle: row.seoTitle,
    seoDescription: row.seoDescription,
    contentHtml: row.contentHtml,
    adExcluded: row.adExcluded,
    publishedAt: row.publishedAt,
    updatedAt: row.updatedAt,
    relatedIds: row.relatedFrom.map((relation) => relation.targetId),
    versions: row.versions,
  };
}

export async function listCalculatorCategoryOptions(): Promise<
  Array<{ id: string; name: string; slug: string }>
> {
  return prisma.category.findMany({
    where: { kind: "CALCULATOR", isActive: true },
    orderBy: { order: "asc" },
    select: { id: true, name: true, slug: true },
  });
}

export async function listRelatedCalculatorOptions(
  excludeId?: string,
): Promise<Array<{ id: string; name: string; category: string }>> {
  const rows = await prisma.calculator.findMany({
    where: { deletedAt: null, ...(excludeId ? { id: { not: excludeId } } : {}) },
    orderBy: { name: "asc" },
    select: { id: true, name: true, category: { select: { name: true } } },
  });

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    category: row.category.name,
  }));
}

/** Verifica que un slug no esté tomado por otra calculadora. */
export async function isCalculatorSlugTaken(
  slug: string,
  exceptId?: string,
): Promise<boolean> {
  const row = await prisma.calculator.findFirst({
    where: { slug, ...(exceptId ? { id: { not: exceptId } } : {}) },
    select: { id: true },
  });
  return row !== null;
}
