import { describe, expect, it } from "vitest";

import { simuladorDeCuotasCalculator } from "@/calculators/financial/simulador-de-cuotas";
import type { CalcResult } from "@/calculators/types";

import {
  buscarHeadline,
  contextoVacio,
  esperarGraficoCoherente,
  esperarPeso,
} from "./f-helpers";
/**
 * Simulador de cuotas (`installment-simulator`).
 *
 * La matemática es la misma anualidad vencida de `prestamos`. Los valores
 * esperados se verificaron a mano con cuota = P × i ÷ (1 − (1 + i)^−n) y la
 * tolerancia es ±1 peso por el redondeo HALF_UP de cada cuota.
 */

const schema = simuladorDeCuotasCalculator.schema;

function calcular(entrada: Record<string, unknown>): CalcResult {
  return simuladorDeCuotasCalculator.calculate(schema.parse(entrada), contextoVacio());
}

describe("simulador-de-cuotas (installment-simulator)", () => {
  it("compara 12, 24 y 36 meses con 1,5 % mensual", () => {
    // cuota(3.000.000, 1,5 %, n): 275.040, 149.772 y 108.457.
    const resultado = calcular({
      monto: 3000000,
      tasa: 1.5,
      tipoTasa: "periodica-mensual",
      plazoA: 12,
      plazoB: 24,
      plazoC: 36,
    });

    esperarPeso(Number(buscarHeadline(resultado, "Cuota a 12 meses")?.value), 275040);
    esperarPeso(Number(buscarHeadline(resultado, "Cuota a 24 meses")?.value), 149772);
    esperarPeso(Number(buscarHeadline(resultado, "Cuota a 36 meses")?.value), 108457);
    // Más plazo ⇒ cuota menor y más intereses totales.
    expect(resultado.breakdown).toHaveLength(3);
    expect(resultado.breakdown[2]?.note).toContain("Intereses");
    esperarGraficoCoherente(resultado);
    expect(resultado.chart?.labels).toEqual(["12 meses", "24 meses", "36 meses"]);
    expect(resultado.chart?.series[0]?.data).toHaveLength(3);
  });

  it("compara 12, 24 y 36 meses con 24 % EA sobre 3.000.000", () => {
    // i = (1,24)^(1/12) − 1 = 1,8088 % mensual: 280.358, 155.198 y 114.114.
    const resultado = calcular({
      monto: 3000000,
      tasa: 24,
      tipoTasa: "efectiva-anual",
      plazoA: 12,
      plazoB: 24,
      plazoC: 36,
    });

    esperarPeso(Number(buscarHeadline(resultado, "Cuota a 12 meses")?.value), 280358);
    esperarPeso(Number(buscarHeadline(resultado, "Cuota a 24 meses")?.value), 155198);
    esperarPeso(Number(buscarHeadline(resultado, "Cuota a 36 meses")?.value), 114114);
  });

  it("compara 6, 12 y 18 meses con 2 % mensual", () => {
    // 178.526, 94.560 y 66.702 (la cuota a 12 meses coincide con prestamos).
    const resultado = calcular({
      monto: 1000000,
      tasa: 2,
      tipoTasa: "periodica-mensual",
      plazoA: 6,
      plazoB: 12,
      plazoC: 18,
    });

    esperarPeso(Number(buscarHeadline(resultado, "Cuota a 6 meses")?.value), 178526);
    esperarPeso(Number(buscarHeadline(resultado, "Cuota a 12 meses")?.value), 94560);
    esperarPeso(Number(buscarHeadline(resultado, "Cuota a 18 meses")?.value), 66702);
    const cuotas = resultado.chart?.series[0]?.data ?? [];
    expect(cuotas[0]).toBeGreaterThan(cuotas[1] ?? 0);
    expect(cuotas[1]).toBeGreaterThan(cuotas[2] ?? 0);
  });

  it("ignora un plazo de 0 meses y conserva los escenarios válidos", () => {
    const resultado = calcular({
      monto: 1000000,
      tasa: 1,
      tipoTasa: "periodica-mensual",
      plazoA: 0,
      plazoB: 12,
      plazoC: 24,
    });

    expect(resultado.headline).toHaveLength(2);
    expect(resultado.chart?.labels).toEqual(["12 meses", "24 meses"]);
    expect(
      resultado.warnings.some((advertencia) =>
        advertencia.message.includes("plazo de 0 meses"),
      ),
    ).toBe(true);
  });

  it("rechaza la tasa negativa con resultado vacío", () => {
    const resultado = calcular({ monto: 1000000, tasa: -1, plazoA: 12 });

    expect(resultado.headline).toHaveLength(0);
    expect(resultado.warnings[0]?.severity).toBe("danger");
  });

  it("devuelve aviso cuando el monto es cero", () => {
    const resultado = calcular({
      monto: 0,
      tasa: 2,
      plazoA: 12,
      plazoB: 24,
      plazoC: 36,
    });

    expect(resultado.headline).toHaveLength(3);
    expect(resultado.headline.every((metrica) => metrica.value === 0)).toBe(true);
    expect(resultado.warnings[0]?.severity).toBe("info");
  });

  it("el esquema rechaza plazos por encima de 600 meses", () => {
    expect(() =>
      schema.parse({ monto: 1000000, tasa: 2, plazoA: 601 }),
    ).toThrow();
  });
});
