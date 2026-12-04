import { createParamResolver, emptySnapshot } from "@/calculators/shared/params";
import type {
  AnyCalculatorDefinition,
  CalcContext,
  CalcResult,
} from "@/calculators/types";
import { isoToCivil } from "@/lib/dates";
import type {
  LegalParameterSnapshot,
  LegalParameterValue,
} from "@/types/legal-parameters";

/**
 * Fixtures de los parámetros legales para las pruebas unitarias del grupo B.
 *
 * IMPORTANTE: estos valores son HIPÓTESIS DE PRUEBA, no valores oficiales. Se
 * usan para que los cálculos sean deterministas y verificables; no representan
 * el SMMLV, el auxilio de transporte, la jornada ni los recargos vigentes en
 * ningún periodo real. Los porcentajes estatutarios se fijan en los valores
 * legales conocidos solo para comprobar la aritmética.
 */

export const FIXTURE_AS_OF = "2026-12-03";

/** Etiqueta que deben llevar las suites que usan estos fixtures. */
export const FIXTURE_LABEL = "fixtures hipotéticos: no son valores oficiales";

export const FIXTURE_VALUES: Readonly<Record<string, number>> = {
  smmlv: 1_000_000,
  "auxilio-transporte": 100_000,
  "auxilio-transporte-umbral-smmlv": 2,
  "salario-integral-recargo": 30,
  "prima-dias": 30,
  "cesantias-dias": 30,
  "vacaciones-dias": 15,
  "intereses-cesantias": 12,
  "salud-empleado": 4,
  "salud-empleador": 8.5,
  "pension-empleado": 4,
  "pension-empleador": 12,
  "fsp-empleado": 1,
  "arl-clase-1": 0.522,
  "arl-clase-2": 1.044,
  "arl-clase-3": 2.436,
  "arl-clase-4": 4.35,
  "arl-clase-5": 6.96,
  "caja-compensacion": 4,
  sena: 2,
  icbf: 3,
  "incapacidad-porcentaje-1-90": 66.67,
  "incapacidad-porcentaje-91-180": 50,
  "jornada-semanal-horas": 42,
  "recargo-nocturno": 35,
  "recargo-dominical-festivo": 100,
  "hora-extra-diurna": 25,
  "hora-extra-nocturna": 75,
  "hora-extra-dominical-diurna": 125,
  "hora-extra-dominical-nocturna": 175,
};

export type FixtureOptions = {
  asOf?: string;
  /** Sobrescribe valores del fixture (para probar límites). */
  values?: Record<string, number>;
  /** Parámetros que existen pero están pendientes de verificación. */
  pending?: string[];
  /** Parámetros sin ninguna versión vigente. */
  missing?: string[];
};

function buildEntry(key: string, value: number, asOf: string): LegalParameterValue {
  return {
    key,
    label: `Fixture de prueba: ${key}`,
    unit: "fixture",
    status: "VERIFIED",
    value,
    textValue: null,
    validFrom: asOf,
    validTo: null,
    sourceName: "Fixture de prueba",
    sourceUrl: null,
    normativeRef: null,
    verifiedAt: null,
  };
}

function contextFromSnapshot(snapshot: LegalParameterSnapshot): CalcContext {
  return {
    ...createParamResolver(snapshot),
    referenceDate: isoToCivil(snapshot.asOf),
    dryRun: true,
  };
}

/** Contexto de cálculo con parámetros inyectados desde el fixture. */
export function fixtureContext(options: FixtureOptions = {}): CalcContext {
  const asOf = options.asOf ?? FIXTURE_AS_OF;
  const base = emptySnapshot(asOf);
  const pending = new Set(options.pending ?? []);
  const missing = new Set(options.missing ?? []);
  const merged: Record<string, number> = {
    ...FIXTURE_VALUES,
    ...(options.values ?? {}),
  };

  const values: Record<string, LegalParameterValue> = {};
  for (const [key, value] of Object.entries(merged)) {
    if (pending.has(key) || missing.has(key)) continue;
    values[key] = buildEntry(key, value, asOf);
  }

  return contextFromSnapshot({
    ...base,
    values,
    missingKeys: [...pending],
  });
}

/** Contexto sin ningún parámetro legal (snapshot vacío). */
export function emptyContext(asOf: string = FIXTURE_AS_OF): CalcContext {
  return contextFromSnapshot(emptySnapshot(asOf));
}

/** Valida el input con el esquema del motor y ejecuta el cálculo con fixtures. */
export function runWithFixtures(
  calculator: AnyCalculatorDefinition,
  input: unknown,
  options: FixtureOptions = {},
): CalcResult {
  const parsed = calculator.schema.parse(input);
  return calculator.calculate(parsed, fixtureContext(options));
}

/** Ejecuta el cálculo con un snapshot completamente vacío. */
export function runWithEmptySnapshot(
  calculator: AnyCalculatorDefinition,
  input: unknown,
): CalcResult {
  const parsed = calculator.schema.parse(input);
  return calculator.calculate(parsed, emptyContext());
}

/** Lee el valor numérico de una métrica del encabezado. */
export function metricValue(result: CalcResult, label: string): number {
  const metric = result.headline.find((item) => item.label === label);
  if (!metric) throw new Error(`No se encontró la métrica «${label}».`);
  return Number(metric.value);
}

/** Lee el valor numérico de una fila del desglose. */
export function breakdownValue(result: CalcResult, label: string): number {
  const row = result.breakdown.find((item) => item.label === label);
  if (!row) throw new Error(`No se encontró la fila «${label}».`);
  return Number(row.value);
}

/** True si alguna advertencia contiene el texto indicado. */
export function hasWarning(result: CalcResult, fragment: string): boolean {
  return result.warnings.some((warning) =>
    warning.message.toLowerCase().includes(fragment.toLowerCase()),
  );
}

/** True si alguna nota contiene el texto indicado. */
export function hasNote(result: CalcResult, fragment: string): boolean {
  return result.notes.some((note) => note.toLowerCase().includes(fragment.toLowerCase()));
}
