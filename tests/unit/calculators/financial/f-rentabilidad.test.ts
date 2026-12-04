import { describe, expect, it } from "vitest";

import { rentabilidadCalculator } from "@/calculators/financial/rentabilidad";
import type { CalcResult } from "@/calculators/types";

import {
  buscarFila,
  buscarHeadline,
  contextoVacio,
  esperarPeso,
  esperarTasa,
} from "./f-helpers";

/**
 * Rentabilidad (`profitability`).
 *
 * Rentabilidad total = (recuperado ÷ invertido) − 1.
 * Anualizada = (1 + total)^(12 ÷ meses) − 1.
 * La TIR solo se reporta con un flujo único (sin aportes ni retiros);
 * con flujos intermedios se emite una advertencia y no se calcula.
 */

const schema = rentabilidadCalculator.schema;

function calcular(entrada: Record<string, unknown>): CalcResult {
  return rentabilidadCalculator.calculate(schema.parse(entrada), contextoVacio());
}

describe("rentabilidad (profitability)", () => {
  it("1.000.000 convertidos en 1.500.000 en 24 meses", () => {
    // total = 1,5 − 1 = 50 %; anual = 1,5^(12/24) − 1 = 22,4745 %.
    const resultado = calcular({
      inversionInicial: 1000000,
      valorFinal: 1500000,
      plazoMeses: 24,
    });

    esperarPeso(Number(buscarHeadline(resultado, "Ganancia")?.value), 500000);
    esperarTasa(Number(buscarHeadline(resultado, "Rentabilidad total")?.value), 50);
    esperarTasa(
      Number(buscarHeadline(resultado, "Rentabilidad anualizada")?.value),
      22.4745,
      3,
    );
    // Con flujo único la TIR anual está identificada y se reporta.
    esperarTasa(Number(buscarFila(resultado, "TIR anual")?.value), 22.4745, 3);
    expect(resultado.warnings).toHaveLength(0);
  });

  it("una inversión con pérdida: de 1.000.000 a 800.000 en 12 meses", () => {
    const resultado = calcular({
      inversionInicial: 1000000,
      valorFinal: 800000,
      plazoMeses: 12,
    });

    esperarPeso(Number(buscarHeadline(resultado, "Pérdida")?.value), 200000);
    esperarTasa(Number(buscarHeadline(resultado, "Rentabilidad total")?.value), -20);
    esperarTasa(
      Number(buscarHeadline(resultado, "Rentabilidad anualizada")?.value),
      -20,
    );
    expect(
      resultado.warnings.some((advertencia) => advertencia.message.includes("pérdida")),
    ).toBe(true);
  });

  it("con aportes intermedios no calcula la TIR y lo advierte", () => {
    // Invertido = 1.000.000 + 500.000 = 1.500.000; recuperado = 1.800.000.
    // total = 20 %; anualizada = 20 % (12 meses); TIR no identificable.
    const resultado = calcular({
      inversionInicial: 1000000,
      aportes: 500000,
      valorFinal: 1800000,
      plazoMeses: 12,
    });

    esperarTasa(Number(buscarHeadline(resultado, "Rentabilidad total")?.value), 20);
    esperarTasa(
      Number(buscarHeadline(resultado, "Rentabilidad anualizada")?.value),
      20,
    );
    expect(buscarFila(resultado, "TIR anual")).toBeUndefined();
    expect(
      resultado.warnings.some((advertencia) =>
        advertencia.message.includes("No se calcula la TIR"),
      ),
    ).toBe(true);
  });

  it("incluye retiros en el total recuperado", () => {
    // Invertido 1.000.000; recuperado = 1.100.000 valor final + 200.000 retiros.
    // total = 30 %; anualizada (12 meses) = 30 %.
    const resultado = calcular({
      inversionInicial: 1000000,
      valorFinal: 1100000,
      retiros: 200000,
      plazoMeses: 12,
    });

    esperarTasa(Number(buscarHeadline(resultado, "Rentabilidad total")?.value), 30);
    esperarPeso(Number(buscarFila(resultado, "Total recuperado")?.value), 1300000);
  });

  it("con plazo 0 meses no anualiza y avisa", () => {
    const resultado = calcular({
      inversionInicial: 1000000,
      valorFinal: 1100000,
      plazoMeses: 0,
    });

    esperarTasa(Number(buscarHeadline(resultado, "Rentabilidad total")?.value), 10);
    expect(buscarHeadline(resultado, "Rentabilidad anualizada")).toBeUndefined();
    expect(
      resultado.warnings.some((advertencia) =>
        advertencia.message.includes("0 meses"),
      ),
    ).toBe(true);
  });

  it("bloquea el cálculo cuando no hay nada invertido", () => {
    const resultado = calcular({
      inversionInicial: 0,
      aportes: 0,
      valorFinal: 500000,
      plazoMeses: 12,
    });

    expect(resultado.headline).toHaveLength(0);
    expect(resultado.warnings[0]?.severity).toBe("danger");
  });

  it("una pérdida total anualiza a −100 %", () => {
    const resultado = calcular({
      inversionInicial: 1000000,
      valorFinal: 0,
      plazoMeses: 12,
    });

    esperarTasa(
      Number(buscarHeadline(resultado, "Rentabilidad anualizada")?.value),
      -100,
    );
    expect(
      resultado.headline.every((metrica) => Number.isFinite(Number(metrica.value))),
    ).toBe(true);
  });

  it("el esquema rechaza inversiones negativas", () => {
    expect(() =>
      schema.parse({ inversionInicial: -1000, valorFinal: 100, plazoMeses: 12 }),
    ).toThrow();
  });
});
