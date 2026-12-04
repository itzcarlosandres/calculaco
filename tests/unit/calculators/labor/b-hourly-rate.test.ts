import { describe, expect, it } from "vitest";

import { hourlyRateCalculator } from "@/calculators/labor/hourly-rate";

import {
  breakdownValue,
  FIXTURE_LABEL,
  metricValue,
  runWithFixtures,
} from "./b-fixtures";

/**
 * Pruebas de la calculadora de valor de la hora laboral.
 * Los parámetros inyectados son HIPÓTESIS DE PRUEBA, no cifras oficiales:
 * jornada de 42 horas y recargos fijados solo para comprobar la aritmética.
 */

const calculadora = hourlyRateCalculator;

const base = { salarioMensual: 3_000_000 };

describe(`Valor de la hora laboral — ${FIXTURE_LABEL}`, () => {
  it("calcula el divisor y la hora ordinaria con la jornada de 42 horas", () => {
    const result = runWithFixtures(calculadora, base);

    expect(result.blocked).toBeUndefined();
    expect(breakdownValue(result, "Divisor de horas mensuales")).toBe(210);
    // 3.000.000 ÷ 210 = 14.285,71 → 14.286
    expect(metricValue(result, "Valor de la hora ordinaria")).toBe(14_286);
  });

  it("aplica los recargos de hora extra, nocturna y dominical", () => {
    const result = runWithFixtures(calculadora, base);

    expect(metricValue(result, "Hora extra diurna")).toBe(17_857);
    expect(metricValue(result, "Hora nocturna")).toBe(19_286);
    expect(breakdownValue(result, "Hora dominical o festiva (recargo 100 %)")).toBe(28_571);
    expect(breakdownValue(result, "Hora extra nocturna (recargo 75 %)")).toBe(25_000);
    expect(breakdownValue(result, "Hora extra dominical diurna (recargo 125 %)")).toBe(
      32_143,
    );
    expect(breakdownValue(result, "Hora extra dominical nocturna (recargo 175 %)")).toBe(
      39_286,
    );
  });

  it("cambia el divisor cuando cambia la jornada semanal", () => {
    const result = runWithFixtures(calculadora, base, {
      values: { "jornada-semanal-horas": 48 },
    });

    expect(breakdownValue(result, "Divisor de horas mensuales")).toBe(240);
    expect(metricValue(result, "Valor de la hora ordinaria")).toBe(12_500);
  });

  it("redondea HALF_UP al peso el valor de la hora", () => {
    const result = runWithFixtures(
      calculadora,
      { salarioMensual: 1_000_001 },
      { values: { "jornada-semanal-horas": 44 } },
    );

    // Divisor 220; 1.000.001 ÷ 220 = 4.545,459 → 4.545
    expect(breakdownValue(result, "Divisor de horas mensuales")).toBe(220);
    expect(metricValue(result, "Valor de la hora ordinaria")).toBe(4_545);
  });

  it("advierte si la jornada configurada supera 48 horas", () => {
    const result = runWithFixtures(calculadora, base, {
      values: { "jornada-semanal-horas": 50 },
    });

    expect(result.warnings.some((warning) => warning.message.includes("48 horas"))).toBe(
      true,
    );
  });

  it("bloquea el cálculo si falta un recargo", () => {
    const result = runWithFixtures(calculadora, base, { pending: ["recargo-nocturno"] });

    expect(result.headline).toHaveLength(0);
    expect(result.blocked?.missingParams).toContain("recargo-nocturno");
  });

  it("bloquea el cálculo si falta la jornada semanal", () => {
    const result = runWithFixtures(calculadora, base, {
      missing: ["jornada-semanal-horas"],
    });

    expect(result.blocked?.missingParams).toContain("jornada-semanal-horas");
  });

  it("acepta el salario como texto de formulario", () => {
    const result = runWithFixtures(calculadora, { salarioMensual: "3000000" });

    expect(metricValue(result, "Valor de la hora ordinaria")).toBe(14_286);
  });
});
