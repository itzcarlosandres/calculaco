import { describe, expect, it } from "vitest";

import { liquidacionLaboralCalculator } from "@/calculators/labor/liquidacion-laboral";

import {
  breakdownValue,
  FIXTURE_LABEL,
  metricValue,
  runWithFixtures,
} from "./a-fixtures";

/**
 * Pruebas de la liquidación laboral con parámetros de fixture.
 * Los valores inyectados son HIPÓTESIS DE PRUEBA, no cifras oficiales.
 */

const calculadora = liquidacionLaboralCalculator;

const base = {
  salarioMensual: 2_000_000,
  fechaIngreso: "2026-01-01",
  fechaRetiro: "2026-12-31",
  tipoContrato: "indefinido",
  motivo: "renuncia",
  recibeAuxilioTransporte: "no",
};

describe(`Liquidación laboral — ${FIXTURE_LABEL}`, () => {
  it("liquida un año completo: cesantías, intereses, prima y vacaciones", () => {
    const result = runWithFixtures(calculadora, base);

    expect(result.blocked).toBeUndefined();
    expect(breakdownValue(result, "Días de servicio liquidables")).toBe(360);
    expect(metricValue(result, "Cesantías")).toBe(2_000_000);
    expect(metricValue(result, "Intereses sobre cesantías")).toBe(240_000);
    expect(metricValue(result, "Prima de servicios")).toBe(2_000_000);
    expect(metricValue(result, "Vacaciones")).toBe(1_000_000);
    expect(metricValue(result, "Total liquidación estimada")).toBe(5_240_000);
  });

  it("suma la indemnización del art. 64 CST en despido sin justa causa", () => {
    const result = runWithFixtures(calculadora, {
      ...base,
      motivo: "despido-sin-justa-causa",
    });

    expect(metricValue(result, "Indemnización")).toBe(2_000_000);
    expect(metricValue(result, "Total liquidación estimada")).toBe(7_240_000);
  });

  it("no reconoce indemnización en renuncia, mutuo acuerdo ni despido con justa causa", () => {
    for (const motivo of ["renuncia", "mutuo-acuerdo", "despido-con-justa-causa"]) {
      const result = runWithFixtures(calculadora, { ...base, motivo });
      expect(result.headline.some((item) => item.label === "Indemnización")).toBe(false);
      expect(metricValue(result, "Total liquidación estimada")).toBe(5_240_000);
    }
  });

  it("liquida de forma proporcional por 90 días de servicio", () => {
    const result = runWithFixtures(calculadora, {
      ...base,
      fechaRetiro: "2026-04-01",
    });

    expect(metricValue(result, "Cesantías")).toBe(500_000);
    expect(metricValue(result, "Intereses sobre cesantías")).toBe(15_000);
    expect(metricValue(result, "Prima de servicios")).toBe(500_000);
    expect(metricValue(result, "Vacaciones")).toBe(250_000);
    expect(metricValue(result, "Total liquidación estimada")).toBe(1_265_000);
  });

  it("no calcula nada y advierte cuando las fechas son iguales (0 días)", () => {
    const result = runWithFixtures(calculadora, {
      ...base,
      fechaRetiro: "2026-01-01",
    });

    expect(result.headline).toHaveLength(0);
    expect(result.breakdown).toHaveLength(0);
    expect(result.warnings[0]?.severity).toBe("danger");
    expect(result.warnings[0]?.message).toMatch(/retiro.*posterior/i);
  });

  it("liquida un solo día de servicio con redondeo al peso", () => {
    const result = runWithFixtures(calculadora, {
      ...base,
      fechaRetiro: "2026-01-02",
    });

    expect(metricValue(result, "Cesantías")).toBe(5_556);
    expect(metricValue(result, "Intereses sobre cesantías")).toBe(2);
    expect(metricValue(result, "Prima de servicios")).toBe(5_556);
    expect(metricValue(result, "Vacaciones")).toBe(2_778);
    expect(metricValue(result, "Total liquidación estimada")).toBe(13_892);
  });

  it("mantiene 360 días liquidables en un año bisiesto", () => {
    const result = runWithFixtures(calculadora, {
      ...base,
      fechaIngreso: "2024-01-01",
      fechaRetiro: "2024-12-31",
    });

    expect(breakdownValue(result, "Días de servicio liquidables")).toBe(360);
    expect(metricValue(result, "Cesantías")).toBe(2_000_000);
    expect(metricValue(result, "Vacaciones")).toBe(1_000_000);
  });

  it("incluye el auxilio de transporte en la base de cesantías y prima cuando el salario es bajo", () => {
    const result = runWithFixtures(calculadora, {
      ...base,
      salarioMensual: 1_500_000,
      recibeAuxilioTransporte: "si",
    });

    expect(metricValue(result, "Cesantías")).toBe(1_600_000);
    expect(metricValue(result, "Prima de servicios")).toBe(1_600_000);
    expect(metricValue(result, "Intereses sobre cesantías")).toBe(192_000);
    expect(metricValue(result, "Vacaciones")).toBe(750_000);
    expect(metricValue(result, "Total liquidación estimada")).toBe(4_142_000);
  });

  it("excluye el auxilio y advierte cuando el salario supera el umbral de 2 SMMLV", () => {
    const result = runWithFixtures(calculadora, {
      ...base,
      salarioMensual: 3_000_000,
      recibeAuxilioTransporte: "si",
    });

    expect(metricValue(result, "Cesantías")).toBe(3_000_000);
    expect(metricValue(result, "Vacaciones")).toBe(1_500_000);
    expect(
      result.warnings.some((warning) => warning.message.includes("auxilio de transporte no aplica")),
    ).toBe(true);
  });

  it("redondea HALF_UP al peso en un valor de medio peso exacto", () => {
    const result = runWithFixtures(calculadora, {
      ...base,
      salarioMensual: 2_000_001,
      fechaRetiro: "2026-07-01",
    });

    // 2.000.001 × 180 ÷ 360 = 1.000.000,5 → HALF_UP = 1.000.001
    expect(metricValue(result, "Cesantías")).toBe(1_000_001);
    expect(metricValue(result, "Prima de servicios")).toBe(1_000_001);
    expect(metricValue(result, "Vacaciones")).toBe(500_000);
  });

  it("estima los salarios faltantes en contrato a término fijo con despido sin justa causa", () => {
    const result = runWithFixtures(calculadora, {
      ...base,
      fechaRetiro: "2026-07-01",
      tipoContrato: "fijo",
      motivo: "despido-sin-justa-causa",
      fechaFinContrato: "2027-01-01",
    });

    expect(metricValue(result, "Indemnización")).toBe(12_000_000);
  });

  it("advierte y no estima indemnización en contrato por obra o labor", () => {
    const result = runWithFixtures(calculadora, {
      ...base,
      tipoContrato: "obra",
      motivo: "despido-sin-justa-causa",
    });

    expect(
      breakdownValue(result, "Indemnización por despido sin justa causa"),
    ).toBe(0);
    expect(
      result.warnings.some((warning) => warning.message.includes("obra o labor")),
    ).toBe(true);
  });

  it("se bloquea cuando un parámetro obligatorio está pendiente de verificación", () => {
    const result = runWithFixtures(calculadora, base, { pending: ["smmlv"] });

    expect(result.blocked).toBeDefined();
    expect(result.blocked?.missingParams).toContain("smmlv");
    expect(result.headline).toHaveLength(0);
  });

  it("se bloquea cuando falta un parámetro obligatorio", () => {
    const result = runWithFixtures(calculadora, base, {
      missing: ["intereses-cesantias"],
    });

    expect(result.blocked?.missingParams).toContain("intereses-cesantias");
  });
});
