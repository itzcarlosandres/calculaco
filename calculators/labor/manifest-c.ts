import type { AnyCalculatorDefinition } from "../types";

import { saludYPensionCalculator } from "./salud-y-pension";

/**
 * Manifest (grupo C) de calculadoras laborales: aportes a seguridad social.
 *
 * Se mantiene separado de los grupos A y B para no alterar sus contratos de
 * pruebas. Se agrega a `ALL_CALCULATORS` a través de `calculators/registry.ts`.
 */
export const laborCalculatorsC: AnyCalculatorDefinition[] = [saludYPensionCalculator];
