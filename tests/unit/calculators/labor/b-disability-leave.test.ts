import { describe, expect, it } from "vitest";

import { disabilityLeaveCalculator } from "@/calculators/labor/disability-leave";

import {
  breakdownValue,
  FIXTURE_LABEL,
  hasWarning,
  metricValue,
  runWithEmptySnapshot,
  runWithFixtures,
} from "./b-fixtures";

/**
 * Pruebas de la calculadora de incapacidades.
 * Los parámetros inyectados son HIPÓTESIS DE PRUEBA, no cifras oficiales.
 */

const calculadora = disabilityLeaveCalculator;

const baseEnfermedad = {
  salarioMensual: 3_000_000,
  diasIncapacidad: 10,
  tipo: "enfermedad-general",
};

describe(`Incapacidades — ${FIXTURE_LABEL}`, () => {
  it("reconoce el 100 % en accidente laboral sin necesitar parámetros", () => {
    const result = runWithEmptySnapshot(calculadora, {
      salarioMensual: 3_000_000,
      diasIncapacidad: 30,
      tipo: "accidente-laboral",
    });

    expect(result.blocked).toBeUndefined();
    expect(metricValue(result, "Subsidio de incapacidad")).toBe(3_000_000);
    expect(breakdownValue(result, "Porcentaje aplicado")).toBe(100);
  });

  it("liquida el primer tramo de enfermedad general", () => {
    const result = runWithFixtures(calculadora, baseEnfermedad);

    expect(result.blocked).toBeUndefined();
    // 3.000.000 ÷ 30 × 10 × 66,67 % = 666.700
    expect(metricValue(result, "Subsidio de incapacidad")).toBe(666_700);
    expect(breakdownValue(result, "Primer tramo (días 1 a 90)")).toBe(666_700);
    expect(breakdownValue(result, "Segundo tramo (días 91 a 180)")).toBe(0);
  });

  it("liquida el tramo proporcional de 91 a 180 días", () => {
    const result = runWithFixtures(calculadora, {
      ...baseEnfermedad,
      diasIncapacidad: 150,
    });

    expect(breakdownValue(result, "Primer tramo (días 1 a 90)")).toBe(6_000_300);
    expect(breakdownValue(result, "Segundo tramo (días 91 a 180)")).toBe(3_000_000);
    expect(metricValue(result, "Subsidio de incapacidad")).toBe(9_000_300);
    expect(hasWarning(result, "segundo tramo")).toBe(true);
  });

  it("cubre el límite de 180 días", () => {
    const result = runWithFixtures(calculadora, {
      ...baseEnfermedad,
      diasIncapacidad: 180,
    });

    expect(metricValue(result, "Subsidio de incapacidad")).toBe(10_500_300);
    expect(hasWarning(result, "180 días")).toBe(true);
  });

  it("liquida el día 91 con el porcentaje del segundo tramo", () => {
    const result = runWithFixtures(calculadora, {
      ...baseEnfermedad,
      diasIncapacidad: 91,
    });

    expect(breakdownValue(result, "Primer tramo (días 1 a 90)")).toBe(6_000_300);
    expect(breakdownValue(result, "Segundo tramo (días 91 a 180)")).toBe(50_000);
    expect(metricValue(result, "Subsidio de incapacidad")).toBe(6_050_300);
  });

  it("redondea HALF_UP al peso el subsidio de un día", () => {
    const result = runWithFixtures(calculadora, {
      salarioMensual: 1_234_567,
      diasIncapacidad: 1,
      tipo: "enfermedad-general",
    });

    // 1.234.567 × 66,67 % ÷ 30 = 27.436,19 → 27.436
    expect(metricValue(result, "Subsidio de incapacidad")).toBe(27_436);
  });

  it("bloquea la enfermedad general si faltan los porcentajes legales", () => {
    const result = runWithFixtures(calculadora, baseEnfermedad, {
      pending: ["incapacidad-porcentaje-1-90"],
    });

    expect(result.headline).toHaveLength(0);
    expect(result.blocked?.missingParams).toContain("incapacidad-porcentaje-1-90");
  });

  it("no exige los porcentajes de enfermedad general para un accidente laboral", () => {
    const result = runWithFixtures(
      calculadora,
      { salarioMensual: 3_000_000, diasIncapacidad: 15, tipo: "accidente-laboral" },
      { pending: ["incapacidad-porcentaje-1-90", "incapacidad-porcentaje-91-180"] },
    );

    expect(result.blocked).toBeUndefined();
    expect(metricValue(result, "Subsidio de incapacidad")).toBe(1_500_000);
  });

  it("rechaza más de 180 días de incapacidad", () => {
    const parsed = calculadora.schema.safeParse({
      salarioMensual: 3_000_000,
      diasIncapacidad: 181,
      tipo: "enfermedad-general",
    });

    expect(parsed.success).toBe(false);
  });

  it("acepta entradas de formulario como texto", () => {
    const result = runWithFixtures(calculadora, {
      salarioMensual: "3000000",
      diasIncapacidad: "10",
      tipo: "enfermedad-general",
    });

    expect(metricValue(result, "Subsidio de incapacidad")).toBe(666_700);
  });
});
