import { createParamResolver, emptySnapshot } from "@/calculators/shared/params";
import type { CalcContext } from "@/calculators/types";

/**
 * Contexto de cálculo para pruebas unitarias de motores generales.
 *
 * Las herramientas de fechas, unidades y reglas de tres no dependen de
 * parámetros legales; basta con una fecha de referencia civil determinista.
 */
export function testContext(asOf = "2026-12-03"): CalcContext {
  const resolver = createParamResolver(emptySnapshot(asOf));
  return { ...resolver, referenceDate: resolver.date };
}
