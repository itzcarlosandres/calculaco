import { describe, expect, it } from "vitest";

import { socialSecurityCalculator } from "@/calculators/labor/social-security";

import {
  breakdownValue,
  FIXTURE_LABEL,
  hasNote,
  hasWarning,
  metricValue,
  runWithFixtures,
} from "./b-fixtures";

/**
 * Pruebas de la calculadora de seguridad social.
 * Los parámetros inyectados son HIPÓTESIS DE PRUEBA, no cifras oficiales:
 * SMMLV de prueba 1.000.000 y porcentajes estatutarios fijados solo para
 * comprobar la aritmética.
 */

const calculadora = socialSecurityCalculator;

const base = {
  salarioBase: 3_000_000,
  claseRiesgo: "1",
  empleadorExonerado: false,
  umbralExoneracionSmmlv: 10,
  topeIbcSmmlv: 25,
};

describe(`Seguridad social — ${FIXTURE_LABEL}`, () => {
  it("liquida los aportes de trabajador y empleador sin exoneración", () => {
    const result = runWithFixtures(calculadora, base);

    expect(result.blocked).toBeUndefined();
    expect(metricValue(result, "Aportes del trabajador")).toBe(240_000);
    expect(metricValue(result, "Aportes del empleador")).toBe(900_660);
    expect(metricValue(result, "Total aportes mensuales")).toBe(1_140_660);
    expect(breakdownValue(result, "Salud — trabajador")).toBe(120_000);
    expect(breakdownValue(result, "Pensión — trabajador")).toBe(120_000);
    expect(breakdownValue(result, "Salud — empleador")).toBe(255_000);
    expect(breakdownValue(result, "Pensión — empleador")).toBe(360_000);
    expect(breakdownValue(result, "ARL — clase de riesgo 1")).toBe(15_660);
    expect(breakdownValue(result, "Caja de compensación familiar")).toBe(120_000);
    expect(breakdownValue(result, "SENA")).toBe(60_000);
    expect(breakdownValue(result, "ICBF")).toBe(90_000);
  });

  it("aplica la exoneración cuando el salario está por debajo del umbral", () => {
    const result = runWithFixtures(calculadora, {
      ...base,
      salarioBase: 2_000_000,
      empleadorExonerado: true,
    });

    expect(breakdownValue(result, "Salud — empleador")).toBe(0);
    expect(breakdownValue(result, "SENA")).toBe(0);
    expect(breakdownValue(result, "ICBF")).toBe(0);
    expect(metricValue(result, "Aportes del empleador")).toBe(330_440);
    expect(metricValue(result, "Total aportes mensuales")).toBe(490_440);
    expect(hasNote(result, "Exoneración aplicada")).toBe(true);
    expect(hasWarning(result, "exoneración")).toBe(true);
  });

  it("liquida todos los aportes cuando la exoneración está desactivada", () => {
    const result = runWithFixtures(calculadora, {
      ...base,
      salarioBase: 2_000_000,
      empleadorExonerado: false,
    });

    expect(breakdownValue(result, "Salud — empleador")).toBe(170_000);
    expect(breakdownValue(result, "SENA")).toBe(40_000);
    expect(breakdownValue(result, "ICBF")).toBe(60_000);
    expect(metricValue(result, "Aportes del empleador")).toBe(600_440);
    expect(metricValue(result, "Total aportes mensuales")).toBe(760_440);
  });

  it("advierte cuando la exoneración no aplica por superar el umbral", () => {
    const result = runWithFixtures(calculadora, {
      ...base,
      salarioBase: 20_000_000,
      empleadorExonerado: true,
    });

    expect(hasWarning(result, "no aplica")).toBe(true);
    expect(breakdownValue(result, "Salud — empleador")).toBe(1_700_000);
    expect(metricValue(result, "Aportes del empleador")).toBe(6_004_400);
  });

  it("respeta el umbral de exoneración editable", () => {
    const noAplica = runWithFixtures(calculadora, {
      ...base,
      salarioBase: 2_000_000,
      empleadorExonerado: true,
      umbralExoneracionSmmlv: 1,
    });
    expect(hasWarning(noAplica, "no aplica")).toBe(true);

    const aplica = runWithFixtures(calculadora, {
      ...base,
      salarioBase: 2_000_000,
      empleadorExonerado: true,
      umbralExoneracionSmmlv: 3,
    });
    expect(breakdownValue(aplica, "SENA")).toBe(0);
    expect(hasNote(aplica, "Exoneración aplicada")).toBe(true);
  });

  it("usa la tarifa de la clase de riesgo elegida", () => {
    const result = runWithFixtures(calculadora, { ...base, claseRiesgo: "5" });

    expect(breakdownValue(result, "ARL — clase de riesgo 5")).toBe(208_800);
    expect(metricValue(result, "Aportes del empleador")).toBe(1_093_800);
  });

  it("aplica el tope de cotización", () => {
    const result = runWithFixtures(calculadora, { ...base, salarioBase: 30_000_000 });

    expect(breakdownValue(result, "Base de cotización (IBC)")).toBe(25_000_000);
    expect(breakdownValue(result, "ARL — clase de riesgo 1")).toBe(130_500);
    expect(metricValue(result, "Aportes del empleador")).toBe(7_505_500);
    expect(metricValue(result, "Total aportes mensuales")).toBe(9_505_500);
    expect(hasWarning(result, "tope")).toBe(true);
  });

  it("bloquea si la tarifa de ARL de la clase elegida está pendiente", () => {
    const result = runWithFixtures(calculadora, base, { pending: ["arl-clase-1"] });

    expect(result.headline).toHaveLength(0);
    expect(result.blocked?.missingParams).toContain("arl-clase-1");
    expect(result.blocked?.reason).toContain("clase de riesgo 1");
  });

  it("bloquea si falta un parámetro obligatorio", () => {
    const result = runWithFixtures(calculadora, base, { missing: ["caja-compensacion"] });

    expect(result.blocked?.missingParams).toContain("caja-compensacion");
  });

  it("acepta el interruptor de exoneración como texto de formulario", () => {
    const result = runWithFixtures(calculadora, {
      ...base,
      salarioBase: 2_000_000,
      empleadorExonerado: "true",
    });

    expect(breakdownValue(result, "Salud — empleador")).toBe(0);
  });
});
