import { describe, expect, it } from "vitest";

import { recargosDominicalesFestivosCalculator } from "@/calculators/labor/recargos-dominicales-festivos";

import {
  breakdownValue,
  FIXTURE_LABEL,
  hasWarning,
  metricValue,
  runWithFixtures,
} from "./a-fixtures";

/**
 * Pruebas de recargos dominicales y festivos con parámetros de fixture.
 * Los valores inyectados son HIPÓTESIS DE PRUEBA, no cifras oficiales.
 */

const calculadora = recargosDominicalesFestivosCalculator;

const base = {
  salarioMensual: 2_100_000,
  horasDominicalesDiurnas: 8,
  horasDominicalesNocturnas: 2,
};

describe(`Recargos dominicales y festivos — ${FIXTURE_LABEL}`, () => {
  it("liquida horas diurnas y nocturnas de domingo con salario divisible", () => {
    const result = runWithFixtures(calculadora, base);

    expect(result.blocked).toBeUndefined();
    expect(breakdownValue(result, "Divisor mensual")).toBe(210);
    // 8 × 10.000 × 1,90 + 2 × 10.000 × 2,25 = 152.000 + 45.000
    expect(metricValue(result, "Total recargos dominicales/festivos")).toBe(197_000);
  });

  it("suma los recargos dominical y nocturno en la hora nocturna", () => {
    const result = runWithFixtures(calculadora, {
      salarioMensual: 2_100_000,
      horasDominicalesDiurnas: 1,
      horasDominicalesNocturnas: 1,
    });

    // Hora ordinaria: 2.100.000 ÷ 210 = 10.000.
    // Diurna 190 % → 19.000; nocturna 225 % → 22.500.
    expect(metricValue(result, "Total recargos dominicales/festivos")).toBe(41_500);
    expect(metricValue(result, "Valor hora dominical/festiva nocturna")).toBe(22_500);
  });

  it("redondea el total de ocho horas diurnas con salario no divisible", () => {
    const result = runWithFixtures(calculadora, {
      salarioMensual: 1_000_000,
      horasDominicalesDiurnas: 8,
      horasDominicalesNocturnas: 0,
    });

    // 8 × (1.000.000 ÷ 210) × 1,90 = 72.380,95 → 72.381
    expect(metricValue(result, "Total recargos dominicales/festivos")).toBe(72_381);
  });

  it("no liquida nada y advierte cuando no hay horas dominicales o festivas", () => {
    const result = runWithFixtures(calculadora, {
      ...base,
      horasDominicalesDiurnas: 0,
      horasDominicalesNocturnas: 0,
    });

    expect(metricValue(result, "Total recargos dominicales/festivos")).toBe(0);
    expect(hasWarning(result, "no se ingresaron horas")).toBe(true);
  });

  it("usa el divisor de 240 con la jornada anterior de 48 horas", () => {
    const result = runWithFixtures(
      calculadora,
      {
        salarioMensual: 2_400_000,
        horasDominicalesDiurnas: 1,
        horasDominicalesNocturnas: 1,
      },
      { values: { "jornada-semanal-horas": 48 } },
    );

    // 10.000 × 1,90 + 10.000 × 2,25 = 19.000 + 22.500
    expect(breakdownValue(result, "Divisor mensual")).toBe(240);
    expect(metricValue(result, "Total recargos dominicales/festivos")).toBe(41_500);
  });

  it("usa los recargos de los parámetros legales y no constantes escondidas", () => {
    const result = runWithFixtures(calculadora, base, {
      values: { "recargo-dominical-festivo": 50, "recargo-nocturno": 20 },
    });

    // Diurnas: 8 × 10.000 × 1,50 = 120.000; nocturnas: 2 × 10.000 × 1,70 = 34.000
    expect(metricValue(result, "Total recargos dominicales/festivos")).toBe(154_000);
  });

  it("se bloquea cuando el recargo dominical está pendiente", () => {
    const result = runWithFixtures(calculadora, base, {
      pending: ["recargo-dominical-festivo"],
    });

    expect(result.blocked).toBeDefined();
    expect(result.blocked?.missingParams).toContain("recargo-dominical-festivo");
  });

  it("se bloquea cuando falta el recargo nocturno necesario para la combinación", () => {
    const result = runWithFixtures(calculadora, base, {
      missing: ["recargo-nocturno"],
    });

    expect(result.blocked?.missingParams).toContain("recargo-nocturno");
  });

  it("no devuelve números inválidos cuando el salario es cero", () => {
    const result = runWithFixtures(calculadora, { ...base, salarioMensual: 0 });

    expect(result.headline).toHaveLength(0);
    expect(result.warnings[0]?.severity).toBe("danger");
  });
});
