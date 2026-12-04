import { describe, expect, it } from "vitest";

import { cesantiasCalculator } from "@/calculators/labor/cesantias";

import {
  breakdownValue,
  FIXTURE_LABEL,
  hasWarning,
  metricValue,
  runWithFixtures,
} from "./a-fixtures";

/**
 * Pruebas de cesantías con parámetros de fixture.
 * Los valores inyectados son HIPÓTESIS DE PRUEBA, no cifras oficiales.
 */

const calculadora = cesantiasCalculator;

const base = {
  salarioMensual: 2_000_000,
  fechaIngreso: "2026-01-01",
  fechaRetiro: "2026-12-31",
  recibeAuxilioTransporte: "no",
};

describe(`Cesantías — ${FIXTURE_LABEL}`, () => {
  it("liquida un año completo: 30 días de salario", () => {
    const result = runWithFixtures(calculadora, base);

    expect(result.blocked).toBeUndefined();
    expect(metricValue(result, "Días de cesantías causados")).toBe(30);
    expect(metricValue(result, "Cesantías causadas")).toBe(2_000_000);
    expect(breakdownValue(result, "Días de servicio liquidables")).toBe(360);
  });

  it("liquida de forma proporcional por 90 días", () => {
    const result = runWithFixtures(calculadora, { ...base, fechaRetiro: "2026-04-01" });

    expect(metricValue(result, "Días de cesantías causados")).toBe(7.5);
    expect(metricValue(result, "Cesantías causadas")).toBe(500_000);
  });

  it("liquida un solo día de servicio con redondeo", () => {
    const result = runWithFixtures(calculadora, { ...base, fechaRetiro: "2026-01-02" });

    // 2.000.000 ÷ 360 = 5.555,56 → HALF_UP = 5.556
    expect(metricValue(result, "Cesantías causadas")).toBe(5_556);
  });

  it("no calcula nada y advierte cuando las fechas son iguales (0 días)", () => {
    const result = runWithFixtures(calculadora, { ...base, fechaRetiro: "2026-01-01" });

    expect(result.headline).toHaveLength(0);
    expect(result.warnings[0]?.severity).toBe("danger");
  });

  it("mantiene 360 días liquidables en un año bisiesto", () => {
    const result = runWithFixtures(calculadora, {
      ...base,
      fechaIngreso: "2024-01-01",
      fechaRetiro: "2024-12-31",
    });

    expect(breakdownValue(result, "Días de servicio liquidables")).toBe(360);
    expect(metricValue(result, "Cesantías causadas")).toBe(2_000_000);
  });

  it("incluye el auxilio de transporte en la base cuando el salario es bajo", () => {
    const result = runWithFixtures(calculadora, {
      ...base,
      salarioMensual: 1_500_000,
      recibeAuxilioTransporte: "si",
    });

    expect(metricValue(result, "Base de cálculo")).toBe(1_600_000);
    expect(metricValue(result, "Cesantías causadas")).toBe(1_600_000);
  });

  it("excluye el auxilio y advierte cuando el salario supera el umbral", () => {
    const result = runWithFixtures(calculadora, {
      ...base,
      salarioMensual: 3_000_000,
      recibeAuxilioTransporte: "si",
    });

    expect(metricValue(result, "Base de cálculo")).toBe(3_000_000);
    expect(hasWarning(result, "auxilio de transporte no aplica")).toBe(true);
  });

  it("redondea HALF_UP al peso en un valor de medio peso exacto", () => {
    const result = runWithFixtures(calculadora, {
      ...base,
      salarioMensual: 2_000_001,
      fechaRetiro: "2026-07-01",
    });

    // 2.000.001 × 180 ÷ 360 = 1.000.000,5 → HALF_UP = 1.000.001
    expect(metricValue(result, "Cesantías causadas")).toBe(1_000_001);
  });

  it("se bloquea cuando el parámetro de días de cesantías está pendiente", () => {
    const result = runWithFixtures(calculadora, base, { pending: ["cesantias-dias"] });

    expect(result.blocked).toBeDefined();
    expect(result.blocked?.missingParams).toContain("cesantias-dias");
  });

  it("se bloquea cuando falta el SMMLV", () => {
    const result = runWithFixtures(calculadora, base, { missing: ["smmlv"] });

    expect(result.blocked?.missingParams).toContain("smmlv");
  });
});
