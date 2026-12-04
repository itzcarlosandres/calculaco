import { describe, expect, it } from "vitest";

import { interesCompuestoCalculator } from "@/calculators/financial/interes-compuesto";
import type { CalcResult } from "@/calculators/types";

import {
  buscarFila,
  buscarHeadline,
  contextoVacio,
  esperarGraficoCoherente,
  esperarPeso,
} from "./f-helpers";

/**
 * Interés compuesto (`compound-interest`).
 *
 * Los valores se verificaron a mano:
 * - 12 % EA durante 1 año = (1,12) = 1.120.000.
 * - 12 % nominal con capitalización mensual = 1 % mensual: 1,01^12 = 1,12682503.
 * - Aportes: VF = A × ((1 + i)^m − 1) ÷ i.
 * La tabla se redondea HALF_UP al peso por año.
 */

const schema = interesCompuestoCalculator.schema;

function calcular(entrada: Record<string, unknown>): CalcResult {
  return interesCompuestoCalculator.calculate(schema.parse(entrada), contextoVacio());
}

describe("interes-compuesto (compound-interest)", () => {
  it("1.000.000 al 12 % EA durante 1 año con capitalización mensual", () => {
    // Una tasa efectiva anual produce exactamente (1 + 0,12) en un año.
    const resultado = calcular({
      capitalInicial: 1000000,
      tasa: 12,
      tipoTasa: "efectiva-anual",
      capitalizacion: "mensual",
      anios: 1,
    });

    esperarPeso(Number(buscarHeadline(resultado, "Capital final")?.value), 1120000);
    esperarPeso(Number(buscarHeadline(resultado, "Intereses generados")?.value), 120000);
    esperarGraficoCoherente(resultado);
    expect(resultado.chart?.labels).toEqual(["Año 1"]);
  });

  it("1.000.000 al 12 % nominal con capitalización mensual durante 1 año", () => {
    // i_per = 12 % ÷ 12 = 1 %; 1.000.000 × 1,01^12 = 1.126.825,03 → 1.126.825.
    // Comparado con la EA del caso anterior, el nominal produce más intereses.
    const resultado = calcular({
      capitalInicial: 1000000,
      tasa: 12,
      tipoTasa: "nominal-anual",
      capitalizacion: "mensual",
      anios: 1,
    });

    esperarPeso(Number(buscarHeadline(resultado, "Capital final")?.value), 1126825);
    esperarPeso(Number(buscarHeadline(resultado, "Intereses generados")?.value), 126825);
    expect(
      resultado.notes.some((nota) => nota.includes("nominal anual se reparte")),
    ).toBe(true);
  });

  it("suma aportes mensuales: 100.000 al mes además de 1.000.000 inicial", () => {
    // Interés 1 % mensual. Capital: 1.000.000 × 1,01^12 = 1.126.825,03.
    // Aportes: 100.000 × ((1,01^12 − 1) ÷ 0,01) = 1.268.250,30.
    // Total = 2.395.075,33 → 2.395.075; aportado = 1.000.000 + 1.200.000.
    const resultado = calcular({
      capitalInicial: 1000000,
      tasa: 12,
      tipoTasa: "nominal-anual",
      capitalizacion: "mensual",
      anios: 1,
      aporte: 100000,
      frecuenciaAporte: "mensual",
    });

    esperarPeso(Number(buscarHeadline(resultado, "Capital final")?.value), 2395075, 2);
    esperarPeso(Number(buscarHeadline(resultado, "Total aportado")?.value), 2200000);
    esperarPeso(Number(buscarHeadline(resultado, "Intereses generados")?.value), 195075, 2);
  });

  it("genera la tabla año a año con capitalización anual", () => {
    // 1.000.000 × 1,10^3 = 1.331.000; tres filas de tabla y tres etiquetas.
    const resultado = calcular({
      capitalInicial: 1000000,
      tasa: 10,
      tipoTasa: "efectiva-anual",
      capitalizacion: "anual",
      anios: 3,
    });

    esperarPeso(Number(buscarHeadline(resultado, "Capital final")?.value), 1331000);
    expect(resultado.chart?.labels).toEqual(["Año 1", "Año 2", "Año 3"]);
    esperarGraficoCoherente(resultado);
    expect(Number(buscarFila(resultado, "Año 1")?.value)).toBe(1100000);
    expect(Number(buscarFila(resultado, "Año 2")?.value)).toBe(1210000);
  });

  it("capitalización diaria con tasa nominal produce algo más que la mensual", () => {
    // Nominal 12 % con capitalización diaria: i_día = 0,12 ÷ 365.
    const diaria = calcular({
      capitalInicial: 1000000,
      tasa: 12,
      tipoTasa: "nominal-anual",
      capitalizacion: "diaria",
      anios: 1,
    });
    const mensual = calcular({
      capitalInicial: 1000000,
      tasa: 12,
      tipoTasa: "nominal-anual",
      capitalizacion: "mensual",
      anios: 1,
    });

    const finalDiaria = Number(buscarHeadline(diaria, "Capital final")?.value);
    const finalMensual = Number(buscarHeadline(mensual, "Capital final")?.value);
    expect(finalDiaria).toBeGreaterThan(finalMensual);
    expect(finalDiaria).toBeGreaterThan(1126825);
  });

  it("acepta tasa negativa (−50 % EA) con advertencia", () => {
    // 1.000.000 × (1 − 0,50) = 500.000.
    const resultado = calcular({
      capitalInicial: 1000000,
      tasa: -50,
      tipoTasa: "efectiva-anual",
      capitalizacion: "mensual",
      anios: 1,
    });

    esperarPeso(Number(buscarHeadline(resultado, "Capital final")?.value), 500000);
    expect(
      resultado.warnings.some((advertencia) => advertencia.message.includes("negativa")),
    ).toBe(true);
  });

  it("bloquea la tasa −100 % EA (factor cero)", () => {
    const resultado = calcular({
      capitalInicial: 1000000,
      tasa: -100,
      tipoTasa: "efectiva-anual",
      anios: 1,
    });

    expect(resultado.headline).toHaveLength(0);
    expect(resultado.warnings[0]?.severity).toBe("danger");
  });

  it("con plazo de 0 años conserva el capital y avisa", () => {
    const resultado = calcular({
      capitalInicial: 1000000,
      tasa: 12,
      tipoTasa: "efectiva-anual",
      anios: 0,
    });

    expect(Number(buscarHeadline(resultado, "Capital final")?.value)).toBe(1000000);
    expect(resultado.chart).toBeUndefined();
    expect(
      resultado.warnings.some((advertencia) =>
        advertencia.message.includes("0 años"),
      ),
    ).toBe(true);
  });

  it("advierte cuando no hay capital ni aportes", () => {
    const resultado = calcular({
      capitalInicial: 0,
      tasa: 12,
      aporte: 0,
      anios: 5,
    });

    expect(resultado.headline[0]?.value).toBe(0);
    expect(resultado.warnings[0]?.severity).toBe("info");
  });

  it("el esquema rechaza plazos de más de 50 años", () => {
    expect(() =>
      schema.parse({ capitalInicial: 1000000, tasa: 12, anios: 51 }),
    ).toThrow();
  });
});
