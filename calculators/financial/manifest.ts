import type { AnyCalculatorDefinition } from "../types";

import { porcentajesCalculator } from "./porcentajes";

/**
 * Manifest de calculadoras financieras.
 * Cada workstream agrega aquí sus módulos (import + entrada en el arreglo).
 */
export const financialCalculators: AnyCalculatorDefinition[] = [
  porcentajesCalculator,
];
