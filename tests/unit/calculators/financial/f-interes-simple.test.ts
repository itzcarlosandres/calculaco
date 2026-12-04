import { describe, expect, it } from "vitest";

import { interesSimpleCalculator } from "@/calculators/financial/interes-simple";
import type { CalcResult } from "@/calculators/types";

import {
  buscarFila,
  buscarHeadline,
  contextoVacio,
  esperarPeso,
} from "./f-helpers";

/**
 * Interés simple (`simple-interest`): I = C × i × t.
 *
 * Los casos están calculados a mano. La conversión de tiempo usa
 * 1 año = 12 meses = 365 días y 1 mes = 30 días (documentado en el motor).
 */

const schema = interesSimpleCalculator.schema;

function calcular(entrada: Record<string, unknown>): CalcResult {
  return interesSimpleCalculator.calculate(schema.parse(entrada), contextoVacio());
}

describe("interes-simple (simple-interest)", () => {
  it("calcula 1.000.000 al 12 % anual durante 2 años", () => {
    // I = 1.000.000 × 0,12 × 2 = 240.000; F = 1.240.000.
    const resultado = calcular({
      capital: 1000000,
      tasa: 12,
      tipoTasa: "anual",
      tiempo: 2,
      unidadTiempo: "anios",
    });

    esperarPeso(Number(buscarHeadline(resultado, "Interés generado")?.value), 240000);
    esperarPeso(Number(buscarHeadline(resultado, "Capital final")?.value), 1240000);
    expect(resultado.warnings).toHaveLength(0);
  });

  it("calcula 500.000 al 1 % mensual durante 6 meses", () => {
    // I = 500.000 × 0,01 × 6 = 30.000; F = 530.000.
    const resultado = calcular({
      capital: 500000,
      tasa: 1,
      tipoTasa: "mensual",
      tiempo: 6,
      unidadTiempo: "meses",
    });

    esperarPeso(Number(buscarHeadline(resultado, "Interés generado")?.value), 30000);
    esperarPeso(Number(buscarHeadline(resultado, "Capital final")?.value), 530000);
  });

  it("convierte 180 días a años para una tasa anual del 12 %", () => {
    // I = 1.000.000 × 0,12 × (180 ÷ 365) = 59.178,08 → 59.178.
    const resultado = calcular({
      capital: 1000000,
      tasa: 12,
      tipoTasa: "anual",
      tiempo: 180,
      unidadTiempo: "dias",
    });

    esperarPeso(Number(buscarHeadline(resultado, "Interés generado")?.value), 59178);
    esperarPeso(Number(buscarHeadline(resultado, "Capital final")?.value), 1059178);
  });

  it("convierte días a meses para una tasa mensual", () => {
    // 45 días = 1,5 meses; I = 600.000 × 0,02 × 1,5 = 18.000.
    const resultado = calcular({
      capital: 600000,
      tasa: 2,
      tipoTasa: "mensual",
      tiempo: 45,
      unidadTiempo: "dias",
    });

    esperarPeso(Number(buscarHeadline(resultado, "Interés generado")?.value), 18000);
    esperarPeso(Number(buscarFila(resultado, "Tiempo en la unidad de la tasa")?.value), 1.5, 0.0001);
  });

  it("calcula con tasa diaria: 1.000.000 al 0,1 % durante 90 días", () => {
    // I = 1.000.000 × 0,001 × 90 = 90.000.
    const resultado = calcular({
      capital: 1000000,
      tasa: 0.1,
      tipoTasa: "diaria",
      tiempo: 90,
      unidadTiempo: "dias",
    });

    esperarPeso(Number(buscarHeadline(resultado, "Interés generado")?.value), 90000);
  });

  it("devuelve cero y advierte cuando el tiempo es cero", () => {
    const resultado = calcular({
      capital: 1000000,
      tasa: 12,
      tipoTasa: "anual",
      tiempo: 0,
      unidadTiempo: "anios",
    });

    expect(Number(buscarHeadline(resultado, "Interés generado")?.value)).toBe(0);
    expect(
      resultado.warnings.some((advertencia) =>
        advertencia.message.includes("tiempo es cero"),
      ),
    ).toBe(true);
  });

  it("advierte con capital cero sin producir NaN", () => {
    const resultado = calcular({
      capital: 0,
      tasa: 12,
      tipoTasa: "anual",
      tiempo: 2,
      unidadTiempo: "anios",
    });

    expect(resultado.headline[0]?.value).toBe(0);
    expect(resultado.warnings[0]?.severity).toBe("info");
  });

  it("acepta tasa negativa con advertencia y no devuelve NaN", () => {
    // I = 1.000.000 × (−0,05) × 1 = −50.000.
    const resultado = calcular({
      capital: 1000000,
      tasa: -5,
      tipoTasa: "anual",
      tiempo: 1,
      unidadTiempo: "anios",
    });

    esperarPeso(Number(buscarHeadline(resultado, "Interés generado")?.value), -50000);
    expect(resultado.warnings[0]?.severity).toBe("warning");
    expect(
      resultado.headline.every((metrica) => Number.isFinite(Number(metrica.value))),
    ).toBe(true);
  });

  it("el esquema rechaza capital negativo", () => {
    expect(() =>
      schema.parse({
        capital: -100,
        tasa: 12,
        tipoTasa: "anual",
        tiempo: 1,
        unidadTiempo: "anios",
      }),
    ).toThrow();
  });
});
