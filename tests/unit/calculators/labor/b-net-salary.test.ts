import { describe, expect, it } from "vitest";

import { netSalaryCalculator } from "@/calculators/labor/net-salary";

import {
  breakdownValue,
  FIXTURE_LABEL,
  hasWarning,
  metricValue,
  runWithFixtures,
} from "./b-fixtures";

/**
 * Pruebas de la calculadora de salario neto.
 * Los parámetros inyectados son HIPÓTESIS DE PRUEBA, no cifras oficiales:
 * SMMLV de prueba 1.000.000 y porcentajes estatutarios fijados solo para
 * comprobar la aritmética.
 */

const calculadora = netSalaryCalculator;

const base = {
  salarioBruto: 2_000_000,
  otrasDeducciones: 0,
  retencionFuente: 0,
  topeIbcSmmlv: 25,
};

describe(`Salario neto — ${FIXTURE_LABEL}`, () => {
  it("descuenta salud y pensión sin FSP cuando la base no alcanza 4 SMMLV", () => {
    const result = runWithFixtures(calculadora, base);

    expect(result.blocked).toBeUndefined();
    expect(metricValue(result, "Salario neto mensual")).toBe(1_840_000);
    expect(metricValue(result, "Total deducciones")).toBe(160_000);
    expect(breakdownValue(result, "Base de cotización (IBC)")).toBe(2_000_000);
    expect(breakdownValue(result, "Salud — aporte del trabajador")).toBe(80_000);
    expect(breakdownValue(result, "Pensión — aporte del trabajador")).toBe(80_000);
    expect(result.breakdown.some((row) => row.label.includes("Fondo de Solidaridad"))).toBe(
      false,
    );
  });

  it("suma el FSP cuando la base alcanza 4 SMMLV", () => {
    const result = runWithFixtures(calculadora, { ...base, salarioBruto: 8_000_000 });

    expect(metricValue(result, "Salario neto mensual")).toBe(7_280_000);
    expect(metricValue(result, "Total deducciones")).toBe(720_000);
    expect(breakdownValue(result, "Fondo de Solidaridad Pensional (FSP)")).toBe(80_000);
    expect(result.notes.some((note) => note.includes("Fondo de Solidaridad"))).toBe(true);
  });

  it("resta las otras deducciones y la retención en la fuente", () => {
    const result = runWithFixtures(calculadora, {
      ...base,
      otrasDeducciones: 50_000,
      retencionFuente: 100_000,
    });

    expect(metricValue(result, "Total deducciones")).toBe(310_000);
    expect(metricValue(result, "Salario neto mensual")).toBe(1_690_000);
    expect(breakdownValue(result, "Otras deducciones")).toBe(50_000);
    expect(breakdownValue(result, "Retención en la fuente")).toBe(100_000);
  });

  it("aplica el tope de cotización configurado en SMMLV", () => {
    const result = runWithFixtures(calculadora, { ...base, salarioBruto: 30_000_000 });

    expect(breakdownValue(result, "Base de cotización (IBC)")).toBe(25_000_000);
    expect(breakdownValue(result, "Salud — aporte del trabajador")).toBe(1_000_000);
    expect(breakdownValue(result, "Pensión — aporte del trabajador")).toBe(1_000_000);
    expect(breakdownValue(result, "Fondo de Solidaridad Pensional (FSP)")).toBe(250_000);
    expect(metricValue(result, "Salario neto mensual")).toBe(27_750_000);
    expect(hasWarning(result, "tope")).toBe(true);
  });

  it("redondea HALF_UP al peso cada deducción", () => {
    const result = runWithFixtures(calculadora, { ...base, salarioBruto: 1_234_567 });

    // 1.234.567 × 4 % = 49.382,68 → 49.383
    expect(breakdownValue(result, "Salud — aporte del trabajador")).toBe(49_383);
    expect(breakdownValue(result, "Pensión — aporte del trabajador")).toBe(49_383);
    expect(metricValue(result, "Total deducciones")).toBe(98_766);
    expect(metricValue(result, "Salario neto mensual")).toBe(1_135_801);
  });

  it("advierte cuando el salario es inferior a 1 SMMLV", () => {
    const result = runWithFixtures(calculadora, { ...base, salarioBruto: 900_000 });

    expect(hasWarning(result, "inferior a 1 SMMLV")).toBe(true);
    expect(metricValue(result, "Salario neto mensual")).toBe(828_000);
  });

  it("bloquea el cálculo si falta el SMMLV", () => {
    const result = runWithFixtures(calculadora, base, { missing: ["smmlv"] });

    expect(result.headline).toHaveLength(0);
    expect(result.blocked?.missingParams).toContain("smmlv");
  });

  it("bloquea el cálculo si salud del trabajador está pendiente de verificación", () => {
    const result = runWithFixtures(calculadora, base, { pending: ["salud-empleado"] });

    expect(result.blocked?.missingParams).toContain("salud-empleado");
    expect(result.blocked?.reason).toContain("pendientes de verificación");
  });

  it("solo exige el FSP cuando la base alcanza el umbral de 4 SMMLV", () => {
    const sinFsp = runWithFixtures(calculadora, base, { pending: ["fsp-empleado"] });
    expect(sinFsp.blocked).toBeUndefined();
    expect(metricValue(sinFsp, "Salario neto mensual")).toBe(1_840_000);

    const conFsp = runWithFixtures(
      calculadora,
      { ...base, salarioBruto: 8_000_000 },
      { pending: ["fsp-empleado"] },
    );
    expect(conFsp.headline).toHaveLength(0);
    expect(conFsp.blocked?.missingParams).toContain("fsp-empleado");
  });

  it("acepta entradas de formulario como texto y aplica los valores por defecto", () => {
    const result = runWithFixtures(calculadora, {
      salarioBruto: "2000000",
      otrasDeducciones: "",
      retencionFuente: "0",
    });

    expect(metricValue(result, "Salario neto mensual")).toBe(1_840_000);
  });
});
