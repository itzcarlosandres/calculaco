import type { AnyCalculatorDefinition } from "../types";

import { conversorDeUnidadesCalculator } from "./conversor-de-unidades";
import { diasEntreFechasCalculator } from "./dias-entre-fechas";
import { diasHabilesCalculator } from "./dias-habiles";
import { edadCalculator } from "./edad";
import { festivosColombianosCalculator } from "./festivos-colombianos";
import { reglaDeTresCalculator } from "./regla-de-tres";

/**
 * Manifest de herramientas generales (fechas, unidades, reglas de tres).
 * Cada workstream agrega aquí sus módulos (import + entrada en el arreglo).
 */
export const generalCalculators: AnyCalculatorDefinition[] = [
  edadCalculator,
  diasEntreFechasCalculator,
  diasHabilesCalculator,
  festivosColombianosCalculator,
  conversorDeUnidadesCalculator,
  reglaDeTresCalculator,
];
