import { describe, expect, it } from "vitest";

import { interesesDeCesantiasCalculator } from "@/calculators/labor/intereses-de-cesantias";

import {
  breakdownValue,
  FIXTURE_LABEL,
  metricValue,
  runWithFixtures,
} from "./a-fixtures";

/**
 * Pruebas de intereses sobre cesantías con parámetros de fixture.
 * Los valores inyectados son HIPÓTESIS DE PRUEBA, no cifras oficiales.
 */

const calculadora = interesesDeCesantiasCalculator;

const base = {
  saldoCesantias: 2_000_000,
  fechaInicio: "2026-01-01",
  fechaFin: "2026-12-31",
};

describe(`Intereses sobre cesantías — ${FIXTURE_LABEL}`, () => {
  it("causa el 12 % anual sobre un saldo mantenido todo el año", () => {
    const result = runWithFixtures(calculadora, base);

    expect(result.blocked).toBeUndefined();
    expect(metricValue(result, "Intereses sobre cesantías")).toBe(240_000);
    expect(breakdownValue(result, "Días de causación")).toBe(360);
  });

  it("causa intereses proporcionales por 90 días", () => {
    const result = runWithFixtures(calculadora, { ...base, fechaFin: "2026-04-01" });

    expect(metricValue(result, "Intereses sobre cesantías")).toBe(60_000);
    expect(breakdownValue(result, "Días de causación")).toBe(90);
  });

  it("causa un solo día de intereses", () => {
    const result = runWithFixtures(calculadora, { ...base, fechaFin: "2026-01-02" });

    // 2.000.000 × 12 % ÷ 360 = 666,67 → HALF_UP = 667
    expect(metricValue(result, "Intereses sobre cesantías")).toBe(667);
  });

  it("retorna cero y advierte cuando el periodo es de 0 días", () => {
    const result = runWithFixtures(calculadora, { ...base, fechaFin: "2026-01-01" });

    expect(metricValue(result, "Intereses sobre cesantías")).toBe(0);
    expect(result.warnings.some((warning) => warning.severity === "info")).toBe(true);
  });

  it("mantiene la causación anual en un año bisiesto", () => {
    const result = runWithFixtures(calculadora, {
      ...base,
      fechaInicio: "2024-01-01",
      fechaFin: "2024-12-31",
    });

    expect(metricValue(result, "Intereses sobre cesantías")).toBe(240_000);
  });

  it("usa la tasa del parámetro legal y no una constante escondida", () => {
    const result = runWithFixtures(calculadora, base, {
      values: { "intereses-cesantias": 10 },
    });

    expect(metricValue(result, "Intereses sobre cesantías")).toBe(200_000);
  });

  it("redondea HALF_UP al peso en un valor de medio peso exacto", () => {
    const result = runWithFixtures(calculadora, {
      saldoCesantias: 1_500,
      fechaInicio: "2026-01-01",
      fechaFin: "2026-01-02",
    });

    // 1.500 × 12 % ÷ 360 = 0,5 → HALF_UP = 1
    expect(metricValue(result, "Intereses sobre cesantías")).toBe(1);
  });

  it("retorna cero y advierte cuando el saldo de cesantías es cero", () => {
    const result = runWithFixtures(calculadora, { ...base, saldoCesantias: 0 });

    expect(metricValue(result, "Intereses sobre cesantías")).toBe(0);
    expect(result.warnings.some((warning) => warning.severity === "info")).toBe(true);
  });

  it("rechaza un periodo invertido", () => {
    const result = runWithFixtures(calculadora, {
      ...base,
      fechaInicio: "2026-12-31",
      fechaFin: "2026-01-01",
    });

    expect(result.headline).toHaveLength(0);
    expect(result.warnings[0]?.severity).toBe("danger");
  });

  it("se bloquea cuando la tasa está pendiente de verificación", () => {
    const result = runWithFixtures(calculadora, base, {
      pending: ["intereses-cesantias"],
    });

    expect(result.blocked).toBeDefined();
    expect(result.blocked?.missingParams).toContain("intereses-cesantias");
  });

  it("se bloquea cuando falta la tasa", () => {
    const result = runWithFixtures(calculadora, base, {
      missing: ["intereses-cesantias"],
    });

    expect(result.blocked?.missingParams).toContain("intereses-cesantias");
  });
});
