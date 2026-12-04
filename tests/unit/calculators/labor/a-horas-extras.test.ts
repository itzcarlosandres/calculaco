import { describe, expect, it } from "vitest";

import { horasExtrasCalculator } from "@/calculators/labor/horas-extras";

import {
  breakdownValue,
  FIXTURE_LABEL,
  hasWarning,
  metricValue,
  runWithFixtures,
} from "./a-fixtures";

/**
 * Pruebas de horas extras con parámetros de fixture.
 * Los valores inyectados son HIPÓTESIS DE PRUEBA, no cifras oficiales.
 */

const calculadora = horasExtrasCalculator;

const base = {
  salarioMensual: 2_100_000,
  horasExtraDiurnas: 0,
  horasExtraNocturnas: 0,
  horasExtraDominicalesDiurnas: 0,
  horasExtraDominicalesNocturnas: 0,
};

describe(`Horas extras — ${FIXTURE_LABEL}`, () => {
  it("usa el divisor de la jornada de 42 horas: (42 ÷ 6) × 30 = 210", () => {
    const result = runWithFixtures(calculadora, { ...base, horasExtraDiurnas: 2 });

    expect(result.blocked).toBeUndefined();
    expect(breakdownValue(result, "Divisor mensual")).toBe(210);
    expect(metricValue(result, "Valor hora ordinaria")).toBe(10_000);
    expect(metricValue(result, "Total horas extras")).toBe(25_000);
  });

  it("suma los cuatro tipos de recargo", () => {
    const result = runWithFixtures(calculadora, {
      ...base,
      horasExtraDiurnas: 1,
      horasExtraNocturnas: 1,
      horasExtraDominicalesDiurnas: 1,
      horasExtraDominicalesNocturnas: 1,
    });

    // 12.500 + 17.500 + 20.000 + 25.000
    expect(metricValue(result, "Total horas extras")).toBe(75_000);
    expect(metricValue(result, "Horas extras registradas")).toBe(4);
  });

  it("liquida el ejemplo publicado de dos horas diurnas y una nocturna", () => {
    const result = runWithFixtures(calculadora, {
      ...base,
      horasExtraDiurnas: 2,
      horasExtraNocturnas: 1,
    });

    // 2 × 12.500 + 17.500 = 42.500
    expect(metricValue(result, "Total horas extras")).toBe(42_500);
  });

  it("redondea cada concepto HALF_UP al peso con salario no divisible", () => {
    const result = runWithFixtures(calculadora, {
      ...base,
      salarioMensual: 1_000_000,
      horasExtraDiurnas: 1,
      horasExtraNocturnas: 1,
      horasExtraDominicalesDiurnas: 1,
      horasExtraDominicalesNocturnas: 1,
    });

    // 5.952 + 8.333 + 9.524 + 11.905
    expect(metricValue(result, "Total horas extras")).toBe(35_714);
  });

  it("redondea el total de ocho horas extra diurnas", () => {
    const result = runWithFixtures(calculadora, {
      ...base,
      salarioMensual: 1_000_000,
      horasExtraDiurnas: 8,
    });

    // 8 × (1.000.000 ÷ 210) × 1,25 = 47.619,05 → 47.619
    expect(metricValue(result, "Total horas extras")).toBe(47_619);
  });

  it("no liquida nada y advierte cuando no hay horas extras", () => {
    const result = runWithFixtures(calculadora, base);

    expect(metricValue(result, "Total horas extras")).toBe(0);
    expect(hasWarning(result, "no se ingresaron horas extras")).toBe(true);
  });

  it("usa el divisor de 240 con la jornada anterior de 48 horas", () => {
    const result = runWithFixtures(
      calculadora,
      { ...base, salarioMensual: 2_400_000, horasExtraDiurnas: 1 },
      { values: { "jornada-semanal-horas": 48 } },
    );

    expect(breakdownValue(result, "Divisor mensual")).toBe(240);
    expect(metricValue(result, "Valor hora ordinaria")).toBe(10_000);
    expect(metricValue(result, "Total horas extras")).toBe(12_500);
  });

  it("advierte cuando el total de horas extras supera el máximo semanal de 12", () => {
    const result = runWithFixtures(calculadora, { ...base, horasExtraDiurnas: 13 });

    expect(hasWarning(result, "máximo legal de 12 horas")).toBe(true);
  });

  it("no devuelve números inválidos cuando el salario es cero", () => {
    const result = runWithFixtures(calculadora, {
      ...base,
      salarioMensual: 0,
      horasExtraDiurnas: 2,
    });

    expect(result.headline).toHaveLength(0);
    expect(result.warnings[0]?.severity).toBe("danger");
  });

  it("no se bloquea por el recargo dominical pendiente si no se usan horas dominicales", () => {
    const result = runWithFixtures(
      calculadora,
      { ...base, horasExtraDiurnas: 2 },
      { pending: ["hora-extra-dominical-diurna", "hora-extra-dominical-nocturna"] },
    );

    expect(result.blocked).toBeUndefined();
    expect(metricValue(result, "Total horas extras")).toBe(25_000);
  });

  it("se bloquea si se usan horas dominicales y su recargo está pendiente", () => {
    const result = runWithFixtures(
      calculadora,
      { ...base, horasExtraDominicalesDiurnas: 1 },
      { pending: ["hora-extra-dominical-diurna"] },
    );

    expect(result.blocked).toBeDefined();
    expect(result.blocked?.missingParams).toContain("hora-extra-dominical-diurna");
  });

  it("se bloquea cuando falta un recargo obligatorio del tipo de hora usado", () => {
    const result = runWithFixtures(
      calculadora,
      { ...base, horasExtraNocturnas: 1 },
      { pending: ["hora-extra-nocturna"] },
    );

    expect(result.blocked).toBeDefined();
    expect(result.blocked?.missingParams).toContain("hora-extra-nocturna");
  });

  it("se bloquea cuando falta la jornada semanal", () => {
    const result = runWithFixtures(calculadora, base, {
      missing: ["jornada-semanal-horas"],
    });

    expect(result.blocked?.missingParams).toContain("jornada-semanal-horas");
  });

  it("rechaza horas negativas en el esquema", () => {
    expect(() =>
      calculadora.schema.parse({ ...base, horasExtraDiurnas: -2 }),
    ).toThrow();
  });
});
