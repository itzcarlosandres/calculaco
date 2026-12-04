import { describe, expect, it } from "vitest";

import { inflacionCalculator } from "@/calculators/financial/inflacion";
import type { CalcResult } from "@/calculators/types";

import {
  buscarFila,
  buscarHeadline,
  contextoVacio,
  esperarGraficoCoherente,
  esperarPeso,
  esperarTasa,
} from "./f-helpers";

/**
 * Inflación (`inflation`).
 *
 * factor = (1 + inflación)^años; valor nominal = V × factor;
 * poder de compra = V ÷ factor. La tabla del gráfico incluye el año 0
 * («Hoy») más un punto por año, por lo que tiene años + 1 etiquetas.
 */

const schema = inflacionCalculator.schema;

function calcular(entrada: Record<string, unknown>): CalcResult {
  return inflacionCalculator.calculate(schema.parse(entrada), contextoVacio());
}

describe("inflacion (inflation)", () => {
  it("1.000.000 con 5 % anual durante 3 años", () => {
    // 1,05^3 = 1,157625 → nominal 1.157.625; poder 863.837,61 → 863.838.
    const resultado = calcular({ valorActual: 1000000, inflacionAnual: 5, anios: 3 });

    esperarPeso(Number(buscarHeadline(resultado, "Valor nominal equivalente")?.value), 1157625);
    esperarPeso(
      Number(buscarHeadline(resultado, "Pérdida de poder adquisitivo")?.value),
      136162,
    );
    esperarPeso(Number(buscarFila(resultado, "Poder de compra de hoy")?.value), 863838);
    esperarTasa(Number(buscarHeadline(resultado, "Inflación acumulada")?.value), 15.7625, 3);
    esperarGraficoCoherente(resultado);
    expect(resultado.chart?.labels).toEqual(["Hoy", "Año 1", "Año 2", "Año 3"]);
  });

  it("1.000.000 con 10 % anual durante 2 años", () => {
    // 1,10^2 = 1,21 → nominal 1.210.000; poder 826.446,28 → 826.446;
    // pérdida 173.554.
    const resultado = calcular({ valorActual: 1000000, inflacionAnual: 10, anios: 2 });

    esperarPeso(Number(buscarHeadline(resultado, "Valor nominal equivalente")?.value), 1210000);
    esperarPeso(
      Number(buscarHeadline(resultado, "Pérdida de poder adquisitivo")?.value),
      173554,
    );
    esperarPeso(Number(buscarFila(resultado, "Poder de compra de hoy")?.value), 826446);
  });

  it("con inflación 0 % el poder adquisitivo no cambia", () => {
    const resultado = calcular({ valorActual: 1000000, inflacionAnual: 0, anios: 5 });

    esperarPeso(Number(buscarHeadline(resultado, "Valor nominal equivalente")?.value), 1000000);
    esperarPeso(
      Number(buscarHeadline(resultado, "Pérdida de poder adquisitivo")?.value),
      0,
    );
    expect(resultado.chart?.labels).toHaveLength(6);
    expect(
      resultado.warnings.some((advertencia) => advertencia.message.includes("0 %")),
    ).toBe(true);
  });

  it("con deflación (−5 % anual) el poder adquisitivo aumenta", () => {
    // 0,95^2 = 0,9025; nominal = 902.500; poder = 1.108.033,24 → 1.108.033.
    const resultado = calcular({ valorActual: 1000000, inflacionAnual: -5, anios: 2 });

    esperarPeso(Number(buscarHeadline(resultado, "Valor nominal equivalente")?.value), 902500);
    esperarPeso(
      Number(buscarHeadline(resultado, "Ganancia de poder adquisitivo")?.value),
      108033,
    );
    expect(
      resultado.warnings.some((advertencia) => advertencia.message.includes("deflación")),
    ).toBe(true);
  });

  it("con plazo de 0 años el gráfico tiene solo el punto de hoy", () => {
    const resultado = calcular({ valorActual: 500000, inflacionAnual: 5, anios: 0 });

    esperarPeso(Number(buscarHeadline(resultado, "Valor nominal equivalente")?.value), 500000);
    expect(resultado.chart?.labels).toEqual(["Hoy"]);
    esperarGraficoCoherente(resultado);
    expect(
      resultado.warnings.some((advertencia) => advertencia.message.includes("0 años")),
    ).toBe(true);
  });

  it("bloquea una inflación de −100 % o menos", () => {
    const resultado = calcular({ valorActual: 1000000, inflacionAnual: -100, anios: 3 });

    expect(resultado.headline).toHaveLength(0);
    expect(resultado.warnings[0]?.severity).toBe("danger");
    expect(resultado.warnings[0]?.message).toContain("−100 %");
  });

  it("con valor actual cero devuelve cero sin NaN", () => {
    const resultado = calcular({ valorActual: 0, inflacionAnual: 5, anios: 3 });

    expect(resultado.headline[0]?.value).toBe(0);
    expect(resultado.warnings[0]?.severity).toBe("info");
  });

  it("el esquema limita el plazo a 50 años", () => {
    expect(() =>
      schema.parse({ valorActual: 1000000, inflacionAnual: 5, anios: 51 }),
    ).toThrow();
  });

  it("el esquema rechaza inflaciones absurdas", () => {
    expect(() =>
      schema.parse({ valorActual: 1000000, inflacionAnual: -150, anios: 2 }),
    ).toThrow();
  });
});
