import { createParamResolver, emptySnapshot } from "@/calculators/shared/params";
import type { CalcContext, CalcResult } from "@/calculators/types";

/**
 * Fixtures locales de las pruebas tributarias.
 *
 * IMPORTANTE: estos valores son HIPÓTESIS DE PRUEBA, no cifras legales. Se usan
 * únicamente para verificar la aritmética y el cableado del motor. Nunca deben
 * citarse como tarifas o valores oficiales: los motores leen siempre el
 * snapshot de parámetros legales.
 */

export const REFERENCE_DATE = "2026-12-03";
export const UVT_HIPOTESIS_COP = 50_000;
export const GMF_HIPOTESIS_PORCENTAJE = 0.4;

const HYPOTHESIS_SOURCE_NAME = "Fuente de prueba (hipótesis, no oficial)";
const HYPOTHESIS_NORMATIVE_REF = "Referencia normativa de prueba; no usar como cita";

export type FixtureParam = {
  value: number | null;
  status?: "VERIFIED" | "PENDING_REVIEW";
  unit?: string;
  label?: string;
  validFrom?: string;
  validTo?: string | null;
  sourceName?: string | null;
  sourceUrl?: string | null;
  normativeRef?: string | null;
};

/** Construye un `CalcContext` con un snapshot de parámetros de prueba. */
export function buildContext(
  params: Record<string, FixtureParam>,
  asOf: string = REFERENCE_DATE,
): CalcContext {
  const snapshot = emptySnapshot(asOf);

  for (const [key, fixture] of Object.entries(params)) {
    const status = fixture.status ?? "VERIFIED";
    snapshot.values[key] = {
      key,
      label: fixture.label ?? key,
      unit: fixture.unit ?? "NUMBER",
      status,
      value: status === "VERIFIED" ? fixture.value : null,
      textValue: null,
      validFrom: fixture.validFrom ?? "2026-01-01",
      validTo: fixture.validTo ?? null,
      sourceName: fixture.sourceName ?? HYPOTHESIS_SOURCE_NAME,
      sourceUrl: fixture.sourceUrl ?? null,
      normativeRef: fixture.normativeRef ?? HYPOTHESIS_NORMATIVE_REF,
      verifiedAt: status === "VERIFIED" ? "2026-01-01" : null,
    };
  }

  const resolver = createParamResolver(snapshot);
  return { ...resolver, referenceDate: resolver.date };
}

/** Contexto con UVT hipotética verificada de $50.000. */
export function uvtContext(overrides: Partial<FixtureParam> = {}): CalcContext {
  return buildContext({
    uvt: {
      value: UVT_HIPOTESIS_COP,
      unit: "COP",
      validFrom: "2026-01-01",
      sourceName: "DIAN (fuente de prueba)",
      sourceUrl: "https://www.dian.gov.co",
      normativeRef: "Art. 868 E.T. (referencia de prueba)",
      ...overrides,
    },
  });
}

/** Contexto con tarifa de GMF hipotética verificada del 0,4 %. */
export function gmfContext(overrides: Partial<FixtureParam> = {}): CalcContext {
  return buildContext({
    gmf: {
      value: GMF_HIPOTESIS_PORCENTAJE,
      unit: "PERCENT",
      validFrom: "2026-01-01",
      sourceName: "DIAN (fuente de prueba)",
      sourceUrl: "https://www.dian.gov.co",
      normativeRef: "Art. 870 y ss. E.T. (referencia de prueba)",
      ...overrides,
    },
  });
}

export function metricValue(
  result: CalcResult,
  label: string,
): number | string | undefined {
  return result.headline.find((metric) => metric.label === label)?.value;
}

export function rowValue(
  result: CalcResult,
  label: string,
): number | string | undefined {
  return result.breakdown.find((row) => row.label === label)?.value;
}
