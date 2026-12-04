import { createParamResolver, emptySnapshot } from "@/calculators/shared/params";
import type { CalcContext } from "@/calculators/types";
import type { LegalParameterSnapshot, LegalParameterValue } from "@/types/legal-parameters";

/**
 * Fixtures de prueba para las calculadoras de referencia.
 *
 * Los valores son HIPÓTESIS DE PRUEBA (no valores oficiales): sirven para
 * comprobar la aritmética del motor, no la vigencia normativa.
 */

export function makeSnapshot(
  asOf: string,
  values: Record<string, number | null>,
): LegalParameterSnapshot {
  const snapshot = emptySnapshot(asOf);
  snapshot.values = Object.fromEntries(
    Object.entries(values).map(([key, value]) => [
      key,
      {
        key,
        label: key,
        unit: "PERCENT",
        status: value === null ? "PENDING_REVIEW" : "VERIFIED",
        value,
        textValue: null,
        validFrom: `${asOf.slice(0, 4)}-01-01`,
        validTo: null,
        sourceName: "Fixture de prueba (no oficial)",
        sourceUrl: null,
        normativeRef: null,
        verifiedAt: "2026-12-03",
      } satisfies LegalParameterValue,
    ]),
  );
  return snapshot;
}

export function makeContext(
  asOf: string,
  values: Record<string, number | null>,
): CalcContext {
  const resolver = createParamResolver(makeSnapshot(asOf, values));
  return { ...resolver, referenceDate: resolver.date, dryRun: true };
}

export const TEST_AS_OF = "2026-12-03";
