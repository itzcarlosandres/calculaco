import type { AnyCalculatorDefinition } from "../types";

import { ahorroCalculator } from "./ahorro";
import { amortizacionCalculator } from "./amortizacion";
import { conversorDeTasasCalculator } from "./conversor-de-tasas";
import { descuentosCalculator } from "./descuentos";
import { inflacionCalculator } from "./inflacion";
import { interesCompuestoCalculator } from "./interes-compuesto";
import { interesSimpleCalculator } from "./interes-simple";
import { porcentajesCalculator } from "./porcentajes";
import { prestamosCalculator } from "./prestamos";
import { rentabilidadCalculator } from "./rentabilidad";
import { simuladorDeCuotasCalculator } from "./simulador-de-cuotas";

/**
 * Manifest de calculadoras financieras.
 * Cada workstream agrega aquí sus módulos (import + entrada en el arreglo).
 */
export const financialCalculators: AnyCalculatorDefinition[] = [
  porcentajesCalculator,
  prestamosCalculator,
  simuladorDeCuotasCalculator,
  interesSimpleCalculator,
  interesCompuestoCalculator,
  conversorDeTasasCalculator,
  ahorroCalculator,
  amortizacionCalculator,
  descuentosCalculator,
  rentabilidadCalculator,
  inflacionCalculator,
];
