import type {
  AnyCalculatorDefinition,
  CalculatorCategory,
} from "./types";

import { financialCalculators } from "./financial/manifest";
import { generalCalculators } from "./general/manifest";
import { laborCalculators } from "./labor/manifest";
import { laborCalculatorsB } from "./labor/manifest-b";
import { laborCalculatorsC } from "./labor/manifest-c";
import { taxCalculators } from "./tax/manifest";

/**
 * Registro único de motores de cálculo.
 *
 * Es la fuente de verdad del catálogo: el seed crea las filas en base de datos a
 * partir de este registro y el panel administrativo solo puede asociar motores
 * existentes (nunca ejecuta código introducido desde la interfaz).
 */

export const ALL_CALCULATORS: AnyCalculatorDefinition[] = [
  ...laborCalculators,
  ...laborCalculatorsB,
  ...laborCalculatorsC,
  ...financialCalculators,
  ...taxCalculators,
  ...generalCalculators,
];

const bySlug = new Map<string, AnyCalculatorDefinition>(
  ALL_CALCULATORS.map((calculator) => [calculator.slug, calculator]),
);

const byEngineKey = new Map<string, AnyCalculatorDefinition>(
  ALL_CALCULATORS.map((calculator) => [calculator.engineKey, calculator]),
);

export function getCalculatorBySlug(slug: string): AnyCalculatorDefinition | null {
  return bySlug.get(slug) ?? null;
}

export function getCalculatorByEngineKey(
  engineKey: string,
): AnyCalculatorDefinition | null {
  return byEngineKey.get(engineKey) ?? null;
}

export function getCalculatorsByCategory(
  category: CalculatorCategory,
): AnyCalculatorDefinition[] {
  return ALL_CALCULATORS.filter((calculator) => calculator.category === category);
}

export function getRelatedCalculators(slug: string): AnyCalculatorDefinition[] {
  const calculator = getCalculatorBySlug(slug);
  if (!calculator) return [];
  return calculator.related
    .map((relatedSlug) => bySlug.get(relatedSlug))
    .filter((item): item is AnyCalculatorDefinition => Boolean(item));
}

/** Claves de motor registradas (usadas por el panel administrativo). */
export const REGISTERED_ENGINE_KEYS: string[] = ALL_CALCULATORS.map(
  (calculator) => calculator.engineKey,
);

export function isRegisteredEngineKey(value: string): boolean {
  return byEngineKey.has(value);
}

/** Slugs únicos (validación de integridad en pruebas). */
export const REGISTERED_SLUGS: string[] = ALL_CALCULATORS.map(
  (calculator) => calculator.slug,
);
