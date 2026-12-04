import type { AnyCalculatorDefinition } from "../types";

import { gmfCalculator } from "./gmf";
import { ivaCalculator } from "./iva";
import { pesosAUvtCalculator } from "./pesos-a-uvt";
import { retencionCalculator } from "./retencion";
import { uvtAPesosCalculator } from "./uvt-a-pesos";

/**
 * Manifest de calculadoras tributarias.
 * Cada workstream agrega aquí sus módulos (import + entrada en el arreglo).
 */
export const taxCalculators: AnyCalculatorDefinition[] = [
  ivaCalculator,
  gmfCalculator,
  uvtAPesosCalculator,
  pesosAUvtCalculator,
  retencionCalculator,
];
