import { describe, expect, it } from "vitest";

import { vacacionesCalculator } from "@/calculators/labor/vacaciones";

import {
  breakdownValue,
  FIXTURE_LABEL,
  metricValue,
  runWithFixtures,
} from "./a-fixtures";

/**
 * Pruebas de vacaciones con parámetros de fixture.
 * Los valores inyectados son HIPÓTESIS DE PRUEBA, no cifras oficiales.
 */

const calculadora = vacacionesCalculator;

const base = {
  salarioMensual: 2_000_000,
  fechaIngreso: "2026-01-01",
  fechaRetiro: "2026-12-31",
};

describe(`Vacaciones — ${FIXTURE_LABEL}`, () => {
  it("liquida un año completo: 15 días hábiles y medio salario", () => {
    const result = runWithFixtures(calculadora, base);

    expect(result.blocked).toBeUndefined();
    expect(metricValue(result, "Días hábiles de vacaciones causados")).toBe(15);
    expect(metricValue(result, "Vacaciones causadas en dinero")).toBe(1_000_000);
    expect(breakdownValue(result, "Días de servicio liquidables")).toBe(360);
  });

  it("liquida de forma proporcional por 90 días (3,75 días hábiles)", () => {
    const result = runWithFixtures(calculadora, { ...base, fechaRetiro: "2026-04-01" });

    expect(metricValue(result, "Días hábiles de vacaciones causados")).toBe(3.75);
    expect(metricValue(result, "Vacaciones causadas en dinero")).toBe(250_000);
  });

  it("liquida un solo día de servicio con redondeo", () => {
    const result = runWithFixtures(calculadora, { ...base, fechaRetiro: "2026-01-02" });

    // 2.000.000 ÷ 720 = 2.777,78 → HALF_UP = 2.778
    expect(metricValue(result, "Vacaciones causadas en dinero")).toBe(2_778);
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
    expect(metricValue(result, "Vacaciones causadas en dinero")).toBe(1_000_000);
  });

  it("redondea HALF_UP al peso en un valor de medio peso exacto", () => {
    const result = runWithFixtures(calculadora, { ...base, salarioMensual: 2_000_001 });

    // 2.000.001 × 360 ÷ 720 = 1.000.000,5 → HALF_UP = 1.000.001
    expect(metricValue(result, "Vacaciones causadas en dinero")).toBe(1_000_001);
  });

  it("se bloquea cuando el parámetro de días de vacaciones está pendiente", () => {
    const result = runWithFixtures(calculadora, base, { pending: ["vacaciones-dias"] });

    expect(result.blocked).toBeDefined();
    expect(result.blocked?.missingParams).toContain("vacaciones-dias");
  });

  it("se bloquea cuando falta el parámetro de días de vacaciones", () => {
    const result = runWithFixtures(calculadora, base, { missing: ["vacaciones-dias"] });

    expect(result.blocked?.missingParams).toContain("vacaciones-dias");
  });

  it("rechaza un salario negativo en el esquema", () => {
    expect(() =>
      calculadora.schema.parse({ ...base, salarioMensual: -1 }),
    ).toThrow();
  });
});
