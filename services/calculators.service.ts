import { getCalculatorBySlug, getCalculatorsByCategory } from "@/calculators/registry";
import type { AnyCalculatorDefinition } from "@/calculators/types";
import {
  findCalculatorCategories,
  findCalculatorsByCategorySlug,
  findFeaturedCalculators,
  findPublishedCalculatorBySlug,
  findPublishedCalculatorRoutes,
  findPublishedCalculators,
  findRelatedPublishedCalculators,
  type PublicCalculatorRow,
} from "@/repositories/calculators.repository";

/**
 * Servicio del catálogo público: une la ficha de base de datos con el motor de
 * código registrado. Si una fila existe en base de datos pero su motor no está
 * registrado, se excluye del sitio público (evita errores en producción).
 */

export type PublicCalculator = PublicCalculatorRow & {
  definition: AnyCalculatorDefinition;
};

function withDefinition(row: PublicCalculatorRow): PublicCalculator | null {
  const definition = getCalculatorBySlug(row.slug);
  if (!definition) return null;
  return { ...row, definition };
}

export async function listPublishedCalculators(): Promise<PublicCalculator[]> {
  const rows = await findPublishedCalculators();
  return rows
    .map(withDefinition)
    .filter((row): row is PublicCalculator => row !== null);
}

export async function listFeaturedCalculators(limit = 8): Promise<PublicCalculator[]> {
  const rows = await findFeaturedCalculators(limit);
  const withDefs = rows
    .map(withDefinition)
    .filter((row): row is PublicCalculator => row !== null);
  if (withDefs.length >= limit) return withDefs;

  // Relleno con el resto del catálogo publicado para no dejar la sección vacía.
  const all = await listPublishedCalculators();
  const seen = new Set(withDefs.map((row) => row.slug));
  for (const row of all) {
    if (withDefs.length >= limit) break;
    if (seen.has(row.slug)) continue;
    withDefs.push(row);
  }
  return withDefs;
}

export async function getPublicCalculator(slug: string): Promise<PublicCalculator | null> {
  const row = await findPublishedCalculatorBySlug(slug);
  if (!row) return null;
  return withDefinition(row);
}

export async function getPublicCalculatorByRoute(
  categorySlug: string,
  slug: string,
): Promise<PublicCalculator | null> {
  const calculator = await getPublicCalculator(slug);
  if (!calculator) return null;
  if (calculator.category.slug !== categorySlug) return null;
  return calculator;
}

export async function listCalculatorsByCategory(
  categorySlug: string,
): Promise<PublicCalculator[]> {
  const rows = await findCalculatorsByCategorySlug(categorySlug);
  return rows
    .map(withDefinition)
    .filter((row): row is PublicCalculator => row !== null);
}

export async function listCategories() {
  return findCalculatorCategories();
}

export async function listCalculatorRoutes() {
  const routes = await findPublishedCalculatorRoutes();
  return routes.filter((route) => getCalculatorBySlug(route.slug) !== null);
}

export async function listRelatedCalculators(
  calculatorId: string,
): Promise<PublicCalculator[]> {
  const rows = await findRelatedPublishedCalculators(calculatorId);
  return rows
    .map(withDefinition)
    .filter((row): row is PublicCalculator => row !== null);
}

/**
 * Fallback editorial cuando la base de datos no tiene la ficha (por ejemplo en
 * una instalación recién creada sin seed): usa solo el registro de código.
 */
export function listRegistryCalculatorsByCategory(category: string) {
  return getCalculatorsByCategory(
    category as Parameters<typeof getCalculatorsByCategory>[0],
  );
}
