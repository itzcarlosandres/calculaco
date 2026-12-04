import type { AnyCalculatorDefinition } from "../types";

import { disabilityLeaveCalculator } from "./disability-leave";
import { dismissalSeveranceCalculator } from "./dismissal-severance";
import { hourlyRateCalculator } from "./hourly-rate";
import { independentContributionsCalculator } from "./independent-contributions";
import { integralSalaryCalculator } from "./integral-salary";
import { netSalaryCalculator } from "./net-salary";
import { socialSecurityCalculator } from "./social-security";

/**
 * Manifest (grupo B) de calculadoras laborales: deducciones, aportes e
 * indemnizaciones.
 *
 * Agrupa los motores de salario neto, salario integral, seguridad social,
 * incapacidades, indemnización por despido, valor de la hora y aportes de
 * independientes. Cada módulo es una función pura y se registra en
 * `ALL_CALCULATORS` a través de este arreglo.
 */
export const laborCalculatorsB: AnyCalculatorDefinition[] = [
  netSalaryCalculator,
  integralSalaryCalculator,
  socialSecurityCalculator,
  disabilityLeaveCalculator,
  dismissalSeveranceCalculator,
  hourlyRateCalculator,
  independentContributionsCalculator,
];
