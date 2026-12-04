import { describe, expect, it } from "vitest";

import { primaDeServiciosCalculator } from "@/calculators/labor/prima-de-servicios";

import {
  breakdownValue,
  FIXTURE_LABEL,
  hasWarning,
  metricValue,
  runWithFixtures,
} from "./a-fixtures";

/**
 * Pruebas de prima de servicios con parámetros de fixture.
 * Los valores inyectados son HIPÓTESIS DE PRUEBA, no cifras oficiales.
 */

const calculadora = primaDeServiciosCalculator;

const base = {
  anio: 2026,
  semestre: "1",
  diasTrabajados: 180,
  salarioPromedio: 4_000_000,
};

describe(`Prima de servicios — ${FIXTURE_LABEL}`, () => {
  it("liquida un semestre completo con salario superior al umbral del auxilio", () => {
    const result = runWithFixtures(calculadora, base);

    expect(result.blocked).toBeUndefined();
    expect(metricValue(result, "Prima de servicios causada")).toBe(2_000_000);
    expect(metricValue(result, "Base de cálculo")).toBe(4_000_000);
    expect(breakdownValue(result, "Días trabajados en el semestre")).toBe(180);
  });

  it("liquida de forma proporcional por 90 días", () => {
    const result = runWithFixtures(calculadora, {
      ...base,
      semestre: "2",
      diasTrabajados: 90,
    });

    expect(metricValue(result, "Prima de servicios causada")).toBe(1_000_000);
  });

  it("incluye el auxilio de transporte cuando el salario no supera el umbral", () => {
    const result = runWithFixtures(calculadora, {
      ...base,
      salarioPromedio: 1_500_000,
    });

    // Fixture: auxilio 100.000 → base 1.600.000 × 180 ÷ 360 = 800.000
    expect(metricValue(result, "Base de cálculo")).toBe(1_600_000);
    expect(metricValue(result, "Prima de servicios causada")).toBe(800_000);
  });

  it("aplica el auxilio en el límite exacto de 2 SMMLV", () => {
    const result = runWithFixtures(calculadora, {
      ...base,
      salarioPromedio: 2_000_000,
    });

    expect(metricValue(result, "Base de cálculo")).toBe(2_100_000);
    expect(metricValue(result, "Prima de servicios causada")).toBe(1_050_000);
  });

  it("retorna cero y advierte cuando no hay días trabajados", () => {
    const result = runWithFixtures(calculadora, { ...base, diasTrabajados: 0 });

    expect(metricValue(result, "Prima de servicios causada")).toBe(0);
    expect(result.warnings.some((warning) => warning.severity === "info")).toBe(true);
  });

  it("limita los días al total del primer semestre (181 días en 2026)", () => {
    const result = runWithFixtures(calculadora, { ...base, diasTrabajados: 186 });

    expect(hasWarning(result, "superan los 181")).toBe(true);
    expect(breakdownValue(result, "Días trabajados en el semestre")).toBe(181);
    expect(metricValue(result, "Prima de servicios causada")).toBe(2_011_111);
  });

  it("limita los días al total del segundo semestre (184 días en 2026)", () => {
    const result = runWithFixtures(calculadora, {
      ...base,
      semestre: "2",
      diasTrabajados: 186,
    });

    expect(hasWarning(result, "superan los 184")).toBe(true);
    expect(metricValue(result, "Prima de servicios causada")).toBe(2_044_444);
  });

  it("redondea HALF_UP al peso en un valor de medio peso exacto", () => {
    const result = runWithFixtures(calculadora, {
      ...base,
      salarioPromedio: 4_000_001,
    });

    // 4.000.001 × 180 ÷ 360 = 2.000.000,5 → HALF_UP = 2.000.001
    expect(metricValue(result, "Prima de servicios causada")).toBe(2_000_001);
  });

  it("se bloquea cuando el parámetro de días de prima está pendiente", () => {
    const result = runWithFixtures(calculadora, base, { pending: ["prima-dias"] });

    expect(result.blocked).toBeDefined();
    expect(result.blocked?.missingParams).toContain("prima-dias");
  });

  it("se bloquea cuando falta el auxilio de transporte", () => {
    const result = runWithFixtures(calculadora, base, {
      missing: ["auxilio-transporte"],
    });

    expect(result.blocked?.missingParams).toContain("auxilio-transporte");
  });

  it("rechaza días negativos en el esquema", () => {
    expect(() =>
      calculadora.schema.parse({ ...base, diasTrabajados: -1 }),
    ).toThrow();
  });
});
