import { describe, expect, it } from "vitest";

import { recargosNocturnosCalculator } from "@/calculators/labor/recargos-nocturnos";

import {
  breakdownValue,
  FIXTURE_LABEL,
  hasWarning,
  metricValue,
  runWithFixtures,
} from "./a-fixtures";

/**
 * Pruebas de recargos nocturnos con parámetros de fixture.
 * Los valores inyectados son HIPÓTESIS DE PRUEBA, no cifras oficiales.
 */

const calculadora = recargosNocturnosCalculator;

const base = {
  salarioMensual: 2_100_000,
  horasNocturnas: 4,
};

describe(`Recargos nocturnos — ${FIXTURE_LABEL}`, () => {
  it("liquida cuatro horas nocturnas con salario divisible", () => {
    const result = runWithFixtures(calculadora, base);

    expect(result.blocked).toBeUndefined();
    expect(breakdownValue(result, "Divisor mensual")).toBe(210);
    expect(metricValue(result, "Total recargo nocturno")).toBe(54_000);
  });

  it("liquida una hora nocturna con redondeo HALF_UP", () => {
    const result = runWithFixtures(calculadora, {
      salarioMensual: 1_000_000,
      horasNocturnas: 1,
    });

    // (1.000.000 ÷ 210) × 1,35 = 6.428,57 → 6.429
    expect(metricValue(result, "Total recargo nocturno")).toBe(6_429);
  });

  it("liquida ocho horas nocturnas con redondeo del total", () => {
    const result = runWithFixtures(calculadora, {
      salarioMensual: 1_000_000,
      horasNocturnas: 8,
    });

    // 8 × (1.000.000 ÷ 210) × 1,35 = 51.428,57 → 51.429
    expect(metricValue(result, "Total recargo nocturno")).toBe(51_429);
  });

  it("no liquida nada y advierte cuando no hay horas nocturnas", () => {
    const result = runWithFixtures(calculadora, { ...base, horasNocturnas: 0 });

    expect(metricValue(result, "Total recargo nocturno")).toBe(0);
    expect(hasWarning(result, "no se ingresaron horas nocturnas")).toBe(true);
  });

  it("usa un recargo del parámetro legal y no una constante escondida", () => {
    const result = runWithFixtures(calculadora, base, {
      values: { "recargo-nocturno": 25 },
    });

    // 4 × (2.100.000 ÷ 210) × 1,25 = 4 × 12.500 = 50.000
    expect(metricValue(result, "Total recargo nocturno")).toBe(50_000);
  });

  it("usa el divisor de 240 con la jornada anterior de 48 horas", () => {
    const result = runWithFixtures(
      calculadora,
      { salarioMensual: 2_400_000, horasNocturnas: 1 },
      { values: { "jornada-semanal-horas": 48 } },
    );

    expect(breakdownValue(result, "Divisor mensual")).toBe(240);
    expect(metricValue(result, "Total recargo nocturno")).toBe(13_500);
  });

  it("se bloquea cuando el recargo nocturno está pendiente", () => {
    const result = runWithFixtures(calculadora, base, { pending: ["recargo-nocturno"] });

    expect(result.blocked).toBeDefined();
    expect(result.blocked?.missingParams).toContain("recargo-nocturno");
  });

  it("se bloquea cuando falta la jornada semanal", () => {
    const result = runWithFixtures(calculadora, base, {
      missing: ["jornada-semanal-horas"],
    });

    expect(result.blocked?.missingParams).toContain("jornada-semanal-horas");
  });

  it("no devuelve números inválidos cuando el salario es cero", () => {
    const result = runWithFixtures(calculadora, {
      salarioMensual: 0,
      horasNocturnas: 4,
    });

    expect(result.headline).toHaveLength(0);
    expect(result.warnings[0]?.severity).toBe("danger");
  });
});
