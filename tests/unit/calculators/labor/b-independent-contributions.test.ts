import { describe, expect, it } from "vitest";

import { independentContributionsCalculator } from "@/calculators/labor/independent-contributions";

import {
  breakdownValue,
  FIXTURE_LABEL,
  hasWarning,
  metricValue,
  runWithFixtures,
} from "./b-fixtures";

/**
 * Pruebas de la calculadora de aportes de trabajadores independientes.
 * Los parámetros inyectados son HIPÓTESIS DE PRUEBA, no cifras oficiales:
 * SMMLV de prueba 1.000.000.
 */

const calculadora = independentContributionsCalculator;

const base = {
  ingresoMensual: 5_000_000,
  claseRiesgo: "1",
  porcentajeIbc: 40,
  topeIbcSmmlv: 25,
};

describe(`Aportes de independientes — ${FIXTURE_LABEL}`, () => {
  it("calcula salud del 12,5 %, pensión del 16 % y ARL de la clase I", () => {
    const result = runWithFixtures(calculadora, base);

    expect(result.blocked).toBeUndefined();
    expect(breakdownValue(result, "Ingreso base de cotización (IBC)")).toBe(2_000_000);
    expect(breakdownValue(result, "Salud — componente del afiliado")).toBe(80_000);
    expect(breakdownValue(result, "Salud — componente del empleador")).toBe(170_000);
    expect(breakdownValue(result, "Salud total")).toBe(250_000);
    expect(breakdownValue(result, "Pensión — componente del afiliado")).toBe(80_000);
    expect(breakdownValue(result, "Pensión — componente del empleador")).toBe(240_000);
    expect(breakdownValue(result, "Pensión total")).toBe(320_000);
    expect(breakdownValue(result, "ARL — clase de riesgo 1")).toBe(10_440);
    expect(metricValue(result, "Aporte mensual total")).toBe(580_440);
  });

  it("aplica el mínimo de 1 SMMLV a la base de cotización", () => {
    const result = runWithFixtures(calculadora, { ...base, ingresoMensual: 2_000_000 });

    expect(breakdownValue(result, "Base calculada")).toBe(800_000);
    expect(breakdownValue(result, "Ingreso base de cotización (IBC)")).toBe(1_000_000);
    expect(breakdownValue(result, "Salud total")).toBe(125_000);
    expect(breakdownValue(result, "Pensión total")).toBe(160_000);
    expect(breakdownValue(result, "ARL — clase de riesgo 1")).toBe(5_220);
    expect(metricValue(result, "Aporte mensual total")).toBe(290_220);
    expect(hasWarning(result, "mínimo")).toBe(true);
  });

  it("aplica el tope configurado de cotización", () => {
    const result = runWithFixtures(calculadora, {
      ...base,
      ingresoMensual: 100_000_000,
    });

    expect(breakdownValue(result, "Base calculada")).toBe(40_000_000);
    expect(breakdownValue(result, "Ingreso base de cotización (IBC)")).toBe(25_000_000);
    expect(breakdownValue(result, "Salud total")).toBe(3_125_000);
    expect(breakdownValue(result, "Pensión total")).toBe(4_000_000);
    expect(breakdownValue(result, "ARL — clase de riesgo 1")).toBe(130_500);
    expect(metricValue(result, "Aporte mensual total")).toBe(7_255_500);
    expect(hasWarning(result, "tope")).toBe(true);
  });

  it("usa la tarifa de la clase de riesgo V", () => {
    const result = runWithFixtures(calculadora, { ...base, claseRiesgo: "5" });

    expect(breakdownValue(result, "ARL — clase de riesgo 5")).toBe(139_200);
    expect(metricValue(result, "Aporte mensual total")).toBe(709_200);
  });

  it("permite ajustar el porcentaje de la base de cotización", () => {
    const result = runWithFixtures(calculadora, { ...base, porcentajeIbc: 60 });

    expect(breakdownValue(result, "Ingreso base de cotización (IBC)")).toBe(3_000_000);
    expect(breakdownValue(result, "Salud total")).toBe(375_000);
    expect(breakdownValue(result, "Pensión total")).toBe(480_000);
    expect(breakdownValue(result, "ARL — clase de riesgo 1")).toBe(15_660);
    expect(metricValue(result, "Aporte mensual total")).toBe(870_660);
  });

  it("redondea HALF_UP cada componente al peso", () => {
    const result = runWithFixtures(calculadora, {
      ...base,
      ingresoMensual: 3_333_333,
    });

    // 40 % = 1.333.333,2 → 1.333.333
    expect(breakdownValue(result, "Ingreso base de cotización (IBC)")).toBe(1_333_333);
    // Salud: 4 % = 53.333 y 8,5 % = 113.333 → 166.666
    expect(breakdownValue(result, "Salud total")).toBe(166_666);
    // Pensión: 4 % = 53.333 y 12 % = 160.000 → 213.333
    expect(breakdownValue(result, "Pensión total")).toBe(213_333);
    // ARL: 1.333.333 × 0,522 % = 6.959,99 → 6.960
    expect(breakdownValue(result, "ARL — clase de riesgo 1")).toBe(6_960);
    expect(metricValue(result, "Aporte mensual total")).toBe(386_959);
  });

  it("advierte que el FSP no está incluido cuando el IBC alcanza 4 SMMLV", () => {
    const sinFsp = runWithFixtures(calculadora, base);
    expect(hasWarning(sinFsp, "Fondo de Solidaridad Pensional")).toBe(false);

    const conFsp = runWithFixtures(calculadora, {
      ...base,
      ingresoMensual: 20_000_000,
    });
    expect(hasWarning(conFsp, "Fondo de Solidaridad Pensional")).toBe(true);
  });

  it("bloquea si la tarifa de ARL de la clase elegida está pendiente", () => {
    const result = runWithFixtures(calculadora, base, { pending: ["arl-clase-1"] });

    expect(result.headline).toHaveLength(0);
    expect(result.blocked?.missingParams).toContain("arl-clase-1");
  });

  it("bloquea si falta un componente de la cotización", () => {
    const result = runWithFixtures(calculadora, base, { missing: ["salud-empleador"] });

    expect(result.blocked?.missingParams).toContain("salud-empleador");
  });

  it("acepta entradas de formulario como texto", () => {
    const result = runWithFixtures(calculadora, {
      ingresoMensual: "5000000",
      claseRiesgo: "1",
      porcentajeIbc: "40",
      topeIbcSmmlv: "25",
    });

    expect(metricValue(result, "Aporte mensual total")).toBe(580_440);
  });
});
