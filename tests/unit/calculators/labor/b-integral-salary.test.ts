import { describe, expect, it } from "vitest";

import { integralSalaryCalculator } from "@/calculators/labor/integral-salary";

import {
  breakdownValue,
  FIXTURE_LABEL,
  hasWarning,
  metricValue,
  runWithFixtures,
} from "./b-fixtures";

/**
 * Pruebas de la calculadora de salario integral.
 * Los parámetros inyectados son HIPÓTESIS DE PRUEBA, no cifras oficiales:
 * SMMLV de prueba 1.000.000 y factor prestacional del 30 %.
 */

const calculadora = integralSalaryCalculator;

const base = { salarioOrdinario: 30_000_000, minimoSmmlv: 10 };

describe(`Salario integral — ${FIXTURE_LABEL}`, () => {
  it("aplica el factor prestacional y compáralo con el paquete ordinario", () => {
    const result = runWithFixtures(calculadora, base);

    expect(result.blocked).toBeUndefined();
    expect(metricValue(result, "Salario integral mensual")).toBe(39_000_000);
    expect(metricValue(result, "Mínimo legal")).toBe(13_000_000);
    expect(breakdownValue(result, "Prima de servicios (provisión mensual)")).toBe(
      2_500_000,
    );
    expect(breakdownValue(result, "Cesantías (provisión mensual)")).toBe(2_500_000);
    expect(breakdownValue(result, "Intereses sobre cesantías (provisión mensual)")).toBe(
      300_000,
    );
    expect(breakdownValue(result, "Total paquete ordinario")).toBe(35_300_000);
    expect(metricValue(result, "Diferencia frente al paquete ordinario")).toBe(3_700_000);
    expect(result.warnings).toHaveLength(0);
  });

  it("advierte cuando el salario ordinario no supera 10 SMMLV", () => {
    const result = runWithFixtures(calculadora, { ...base, salarioOrdinario: 10_000_000 });

    expect(hasWarning(result, "solo puede pactarse cuando el salario ordinario supera")).toBe(
      true,
    );
    expect(metricValue(result, "Salario integral mensual")).toBe(13_000_000);
  });

  it("advierte cuando el mínimo legal configurado no se cumple", () => {
    const result = runWithFixtures(calculadora, { ...base, minimoSmmlv: 40 });

    expect(hasWarning(result, "no alcanza el mínimo legal")).toBe(true);
    expect(metricValue(result, "Mínimo legal")).toBe(52_000_000);
  });

  it("advierte cuando el factor prestacional es inferior al 30 %", () => {
    const result = runWithFixtures(
      calculadora,
      { ...base, salarioOrdinario: 12_000_000 },
      { values: { "salario-integral-recargo": 20 } },
    );

    expect(hasWarning(result, "no puede ser inferior al 30 %")).toBe(true);
    expect(metricValue(result, "Salario integral mensual")).toBe(14_400_000);
    expect(breakdownValue(result, "Factor prestacional")).toBe(20);
  });

  it("redondea HALF_UP las provisiones y el salario integral", () => {
    const result = runWithFixtures(calculadora, {
      ...base,
      salarioOrdinario: 1_234_567,
    });

    // 1.234.567 × 1,30 = 1.604.937,1 → 1.604.937
    expect(metricValue(result, "Salario integral mensual")).toBe(1_604_937);
    // 1.234.567 × 30 ÷ 360 = 102.880,58 → 102.881
    expect(breakdownValue(result, "Prima de servicios (provisión mensual)")).toBe(102_881);
    expect(breakdownValue(result, "Intereses sobre cesantías (provisión mensual)")).toBe(
      12_346,
    );
    expect(breakdownValue(result, "Total paquete ordinario")).toBe(1_452_675);
  });

  it("no aplica cuando el mínimo legal no puede alcanzarse con el salario ingresado", () => {
    const result = runWithFixtures(calculadora, { ...base, salarioOrdinario: 5_000_000 });

    expect(hasWarning(result, "solo puede pactarse")).toBe(true);
    expect(hasWarning(result, "no alcanza el mínimo legal")).toBe(true);
    expect(metricValue(result, "Salario integral mensual")).toBe(6_500_000);
  });

  it("bloquea el cálculo si el factor prestacional está pendiente", () => {
    const result = runWithFixtures(calculadora, base, {
      pending: ["salario-integral-recargo"],
    });

    expect(result.headline).toHaveLength(0);
    expect(result.blocked?.missingParams).toContain("salario-integral-recargo");
  });

  it("bloquea el cálculo si falta un insumo de la comparación", () => {
    const result = runWithFixtures(calculadora, base, { missing: ["prima-dias"] });

    expect(result.blocked?.missingParams).toContain("prima-dias");
  });

  it("acepta entradas de formulario como texto", () => {
    const result = runWithFixtures(calculadora, {
      salarioOrdinario: "30000000",
      minimoSmmlv: "10",
    });

    expect(metricValue(result, "Salario integral mensual")).toBe(39_000_000);
  });
});
