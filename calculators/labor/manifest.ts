import type { AnyCalculatorDefinition } from "../types";

import { cesantiasCalculator } from "./cesantias";
import { horasExtrasCalculator } from "./horas-extras";
import { interesesDeCesantiasCalculator } from "./intereses-de-cesantias";
import { liquidacionLaboralCalculator } from "./liquidacion-laboral";
import { primaDeServiciosCalculator } from "./prima-de-servicios";
import { recargosDominicalesFestivosCalculator } from "./recargos-dominicales-festivos";
import { recargosNocturnosCalculator } from "./recargos-nocturnos";
import { vacacionesCalculator } from "./vacaciones";

/**
 * Manifest de calculadoras laborales (grupo A).
 *
 * Agrupa los motores de prestaciones sociales, liquidación, horas extras y
 * recargos. Los motores son funciones puras y se registran en `ALL_CALCULATORS`
 * a través de este arreglo.
 */
export const laborCalculators: AnyCalculatorDefinition[] = [
  liquidacionLaboralCalculator,
  primaDeServiciosCalculator,
  cesantiasCalculator,
  interesesDeCesantiasCalculator,
  vacacionesCalculator,
  horasExtrasCalculator,
  recargosNocturnosCalculator,
  recargosDominicalesFestivosCalculator,
];
