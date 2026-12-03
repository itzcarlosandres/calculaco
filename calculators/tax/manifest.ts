import type { AnyCalculatorDefinition } from "../types";

import { ivaCalculator } from "./iva";

/**
 * Manifest de calculadoras tributarias.
 * Cada workstream agrega aquí sus módulos (import + entrada en el arreglo).
 */
export const taxCalculators: AnyCalculatorDefinition[] = [ivaCalculator];
