import { describe, expect, it } from "vitest";

import { dismissalSeveranceCalculator } from "@/calculators/labor/dismissal-severance";

import {
  breakdownValue,
  FIXTURE_LABEL,
  hasWarning,
  metricValue,
  runWithFixtures,
} from "./b-fixtures";

/**
 * Pruebas de la calculadora de indemnización por despido.
 * Los parámetros inyectados son HIPÓTESIS DE PRUEBA, no cifras oficiales:
 * SMMLV de prueba 1.000.000 (umbral de la tabla en 10 SMMLV).
 */

const calculadora = dismissalSeveranceCalculator;

const indefinido = {
  tipoContrato: "indefinido",
  salarioMensual: 3_000_000,
  fechaIngreso: "2022-06-01",
  fechaTerminacion: "2025-12-01",
};

describe(`Indemnización por despido — ${FIXTURE_LABEL}`, () => {
  it("liquida 30 días por el primer año y 20 por cada año siguiente, proporcional", () => {
    const result = runWithFixtures(calculadora, indefinido);

    expect(result.blocked).toBeUndefined();
    expect(metricValue(result, "Días de indemnización")).toBe(80);
    expect(metricValue(result, "Indemnización por despido")).toBe(8_000_000);
    expect(breakdownValue(result, "Días por el primer año")).toBe(30);
    expect(breakdownValue(result, "Días adicionales por años siguientes")).toBe(50);
    expect(breakdownValue(result, "Total días de indemnización")).toBe(80);
  });

  it("liquida 30 días cuando el servicio no supera un año", () => {
    const seisMeses = runWithFixtures(calculadora, {
      ...indefinido,
      fechaIngreso: "2026-01-01",
      fechaTerminacion: "2026-07-01",
    });
    expect(metricValue(seisMeses, "Días de indemnización")).toBe(30);
    expect(metricValue(seisMeses, "Indemnización por despido")).toBe(3_000_000);
  });

  it("liquida exactamente un año de servicio con los 30 días básicos", () => {
    const result = runWithFixtures(calculadora, {
      ...indefinido,
      fechaIngreso: "2025-12-03",
      fechaTerminacion: "2026-12-03",
    });

    expect(metricValue(result, "Días de indemnización")).toBe(30);
    expect(metricValue(result, "Indemnización por despido")).toBe(3_000_000);
  });

  it("calcula la fracción de año con meses y días (mes comercial de 30 días)", () => {
    const result = runWithFixtures(calculadora, {
      ...indefinido,
      fechaIngreso: "2020-01-01",
      fechaTerminacion: "2021-02-16",
    });

    // 1 año, 1 mes y 15 días → 1,125 años → 30 + 20 × 0,125 = 32,5 días
    expect(metricValue(result, "Días de indemnización")).toBe(32.5);
    expect(metricValue(result, "Indemnización por despido")).toBe(3_250_000);
  });

  it("aplica la tabla de 20 + 15 para salarios iguales o superiores a 10 SMMLV", () => {
    const result = runWithFixtures(calculadora, {
      ...indefinido,
      salarioMensual: 20_000_000,
    });

    expect(metricValue(result, "Días de indemnización")).toBe(57.5);
    expect(metricValue(result, "Indemnización por despido")).toBe(38_333_333);
    expect(hasWarning(result, "igual o superior a 10 SMMLV")).toBe(true);
  });

  it("cambia de tabla justo en el umbral de 10 SMMLV", () => {
    const enElUmbral = runWithFixtures(calculadora, {
      ...indefinido,
      salarioMensual: 10_000_000,
      fechaIngreso: "2026-01-01",
      fechaTerminacion: "2026-07-01",
    });
    expect(metricValue(enElUmbral, "Días de indemnización")).toBe(20);
    expect(metricValue(enElUmbral, "Indemnización por despido")).toBe(6_666_667);

    const bajoElUmbral = runWithFixtures(calculadora, {
      ...indefinido,
      salarioMensual: 9_999_999,
      fechaIngreso: "2026-01-01",
      fechaTerminacion: "2026-07-01",
    });
    expect(metricValue(bajoElUmbral, "Días de indemnización")).toBe(30);
    expect(metricValue(bajoElUmbral, "Indemnización por despido")).toBe(9_999_999);
  });

  it("liquida el contrato a término fijo según el tiempo faltante del plazo", () => {
    const result = runWithFixtures(calculadora, {
      tipoContrato: "termino-fijo",
      salarioMensual: 3_000_000,
      fechaIngreso: "2026-01-01",
      fechaTerminacion: "2026-07-01",
      fechaFinContrato: "2026-12-31",
    });

    expect(breakdownValue(result, "Días faltantes del contrato")).toBe(183);
    expect(metricValue(result, "Indemnización por despido")).toBe(18_300_000);
    expect(hasWarning(result, "no se aplica la tabla")).toBe(true);
  });

  it("no estima el contrato a término fijo sin la fecha de terminación pactada", () => {
    const result = runWithFixtures(calculadora, {
      tipoContrato: "termino-fijo",
      salarioMensual: 3_000_000,
      fechaIngreso: "2026-01-01",
      fechaTerminacion: "2026-07-01",
    });

    expect(result.headline).toHaveLength(0);
    expect(result.warnings[0]?.severity).toBe("danger");
    expect(hasWarning(result, "fecha de terminación pactada")).toBe(true);
  });

  it("devuelve cero cuando el plazo pactado ya había vencido", () => {
    const result = runWithFixtures(calculadora, {
      tipoContrato: "termino-fijo",
      salarioMensual: 3_000_000,
      fechaIngreso: "2026-01-01",
      fechaTerminacion: "2026-07-01",
      fechaFinContrato: "2026-06-30",
    });

    expect(metricValue(result, "Indemnización por despido")).toBe(0);
    expect(hasWarning(result, "plazo pactado ya había vencido")).toBe(true);
  });

  it("no calcula nada si la terminación es anterior al ingreso", () => {
    const result = runWithFixtures(calculadora, {
      ...indefinido,
      fechaIngreso: "2026-06-01",
      fechaTerminacion: "2026-01-01",
    });

    expect(result.headline).toHaveLength(0);
    expect(result.warnings[0]?.severity).toBe("danger");
  });

  it("no calcula nada si las fechas son iguales", () => {
    const result = runWithFixtures(calculadora, {
      ...indefinido,
      fechaIngreso: "2026-01-01",
      fechaTerminacion: "2026-01-01",
    });

    expect(result.headline).toHaveLength(0);
    expect(hasWarning(result, "no hay tiempo de servicio")).toBe(true);
  });

  it("siempre advierte que no incluye salarios ni prestaciones adeudados", () => {
    const result = runWithFixtures(calculadora, indefinido);

    expect(hasWarning(result, "no incluye salarios, prestaciones")).toBe(true);
  });

  it("bloquea el cálculo si falta el SMMLV que define la tabla", () => {
    const result = runWithFixtures(calculadora, indefinido, { missing: ["smmlv"] });

    expect(result.headline).toHaveLength(0);
    expect(result.blocked?.missingParams).toContain("smmlv");
  });

  it("valida que las fechas existan en el calendario", () => {
    const parsed = calculadora.schema.safeParse({
      ...indefinido,
      fechaIngreso: "2026-02-30",
    });

    expect(parsed.success).toBe(false);
  });
});
