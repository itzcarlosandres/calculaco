import { expect } from "vitest";

import { createParamResolver } from "@/calculators/shared/params";
import type { CalcContext, CalcResult } from "@/calculators/types";
import type {
  LegalParameterSnapshot,
  LegalParameterValue,
} from "@/types/legal-parameters";

/**
 * Utilidades comunes de las pruebas financieras (`f-*.test.ts`).
 *
 * Los motores financieros no dependen de parámetros legales, salvo descuentos
 * (tarifa general de IVA). El contexto se construye con un snapshot real para
 * ejercitar el mismo resolvedor que usa la aplicación.
 *
 * Criterio de tolerancia: los importes se redondean HALF_UP al peso en los
 * puntos que documenta cada motor, por lo que las comparaciones admiten ±1 peso
 * (o ±2 en totales acumulados de tablas, donde el redondeo se propaga).
 */

/** Fecha civil de referencia de todas las pruebas de la categoría. */
export const FECHA_REFERENCIA = "2026-12-03";

function valorParametro(key: string, value: number): LegalParameterValue {
  return {
    key,
    label: key,
    unit: "%",
    status: "VERIFIED",
    value,
    textValue: null,
    validFrom: "2026-01-01",
    validTo: null,
    sourceName: "Snapshot de prueba",
    sourceUrl: null,
    normativeRef: null,
    verifiedAt: FECHA_REFERENCIA,
  };
}

/** Construye un `CalcContext` determinista para las pruebas. */
export function crearContexto(options?: {
  params?: Record<string, number>;
  pendientes?: string[];
}): CalcContext {
  const values: Record<string, LegalParameterValue> = {};
  for (const [key, valor] of Object.entries(options?.params ?? {})) {
    values[key] = valorParametro(key, valor);
  }

  const snapshot: LegalParameterSnapshot = {
    asOf: FECHA_REFERENCIA,
    periodLabel: "2026",
    values,
    missingKeys: options?.pendientes ?? [],
  };

  const resolvedor = createParamResolver(snapshot);
  return { ...resolvedor, referenceDate: resolvedor.date };
}

/** Contexto sin parámetros legales (estado «missing» para todos). */
export function contextoVacio(): CalcContext {
  return crearContexto();
}

export function buscarHeadline(
  resultado: CalcResult,
  label: string,
): CalcResult["headline"][number] | undefined {
  return resultado.headline.find((metrica) => metrica.label === label);
}

export function buscarFila(
  resultado: CalcResult,
  label: string,
): CalcResult["breakdown"][number] | undefined {
  return resultado.breakdown.find((fila) => fila.label === label);
}

/** Compara importes en pesos admitiendo el redondeo HALF_UP al peso. */
export function esperarPeso(
  actual: number,
  esperado: number,
  tolerancia = 1,
): void {
  expect(Number.isFinite(actual)).toBe(true);
  expect(
    Math.abs(actual - esperado),
    `se esperaba ${esperado} ±${tolerancia} y se obtuvo ${actual}`,
  ).toBeLessThanOrEqual(tolerancia);
}

/** Compara tasas expresadas en porcentaje con `decimales` de precisión. */
export function esperarTasa(
  actual: number,
  esperado: number,
  decimales = 3,
): void {
  expect(Number.isFinite(actual)).toBe(true);
  expect(actual).toBeCloseTo(esperado, decimales);
}

/** Comprueba que un gráfico tenga etiquetas y series de igual longitud. */
export function esperarGraficoCoherente(resultado: CalcResult): void {
  expect(resultado.chart).toBeDefined();
  const chart = resultado.chart;
  if (!chart) return;
  expect(chart.labels.length).toBeGreaterThan(0);
  for (const serie of chart.series) {
    expect(serie.data.length).toBe(chart.labels.length);
    for (const valor of serie.data) {
      expect(Number.isFinite(valor)).toBe(true);
    }
  }
}
