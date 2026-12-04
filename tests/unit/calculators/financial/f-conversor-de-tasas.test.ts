import { describe, expect, it } from "vitest";

import { conversorDeTasasCalculator } from "@/calculators/financial/conversor-de-tasas";
import type { CalcResult } from "@/calculators/types";

import {
  buscarFila,
  buscarHeadline,
  contextoVacio,
  esperarTasa,
} from "./f-helpers";

/**
 * Conversor de tasas (`rate-converter`).
 *
 * Fórmulas verificadas a mano:
 * - EA → periódica: (1 + EA)^(1/n) − 1.
 * - Periódica → EA: (1 + i_per)^n − 1.
 * - Nominal → periódica: nominal ÷ n; inversa: i_per × n.
 * Los valores visibles se muestran con 4 decimales porcentuales.
 */

const schema = conversorDeTasasCalculator.schema;

function calcular(entrada: Record<string, unknown>): CalcResult {
  return conversorDeTasasCalculator.calculate(schema.parse(entrada), contextoVacio());
}

describe("conversor-de-tasas (rate-converter)", () => {
  it("convierte 12 % EA a mensual: (1,12)^(1/12) − 1 = 0,9489 %", () => {
    const resultado = calcular({
      tasa: 12,
      tipoTasa: "efectiva-anual",
      periodicidad: "mensual",
    });

    esperarTasa(Number(buscarHeadline(resultado, "Tasa efectiva anual (EA)")?.value), 12);
    esperarTasa(
      Number(buscarHeadline(resultado, "Tasa nominal anual")?.value),
      11.3866,
      3,
    );
    esperarTasa(
      Number(buscarHeadline(resultado, "Tasa periódica mensual")?.value),
      0.9489,
      3,
    );
    esperarTasa(
      Number(buscarFila(resultado, "Tasa periódica trimestral")?.value),
      2.8737,
      3,
    );
    esperarTasa(
      Number(buscarFila(resultado, "Tasa periódica semestral")?.value),
      5.8301,
      3,
    );
  });

  it("convierte 12 % nominal anual (capitalización mensual): EA = 12,6825 %", () => {
    // 12 % ÷ 12 = 1 % mensual; (1,01)^12 − 1 = 12,682503 %.
    const resultado = calcular({
      tasa: 12,
      tipoTasa: "nominal-anual",
      periodicidad: "mensual",
    });

    esperarTasa(Number(buscarHeadline(resultado, "Tasa efectiva anual (EA)")?.value), 12.6825, 3);
    esperarTasa(
      Number(buscarHeadline(resultado, "Tasa periódica mensual")?.value),
      1,
    );
    esperarTasa(
      Number(buscarHeadline(resultado, "Tasa nominal anual")?.value),
      12,
    );
  });

  it("convierte 1 % periódica mensual a EA = 12,6825 %", () => {
    const resultado = calcular({
      tasa: 1,
      tipoTasa: "periodica",
      periodicidad: "mensual",
    });

    esperarTasa(Number(buscarHeadline(resultado, "Tasa efectiva anual (EA)")?.value), 12.6825, 3);
    esperarTasa(
      Number(buscarHeadline(resultado, "Tasa nominal anual")?.value),
      12,
    );
  });

  it("convierte 24 % EA a mensual, trimestral y semestral", () => {
    // mensual 1,8088 %; trimestral (1,24)^(1/4) − 1 = 5,5250 %;
    // semestral (1,24)^(1/2) − 1 = 11,3553 %; nominal mensual 21,7051 %.
    const resultado = calcular({
      tasa: 24,
      tipoTasa: "efectiva-anual",
      periodicidad: "mensual",
    });

    esperarTasa(
      Number(buscarHeadline(resultado, "Tasa periódica mensual")?.value),
      1.8088,
      3,
    );
    esperarTasa(
      Number(buscarFila(resultado, "Tasa periódica trimestral")?.value),
      5.525,
      3,
    );
    esperarTasa(
      Number(buscarFila(resultado, "Tasa periódica semestral")?.value),
      11.3553,
      3,
    );
    esperarTasa(
      Number(buscarHeadline(resultado, "Tasa nominal anual")?.value),
      21.7051,
      3,
    );
  });

  it("la tasa periódica anual coincide con la efectiva anual", () => {
    const resultado = calcular({
      tasa: 18,
      tipoTasa: "periodica",
      periodicidad: "anual",
    });

    esperarTasa(Number(buscarHeadline(resultado, "Tasa efectiva anual (EA)")?.value), 18);
    esperarTasa(
      Number(buscarFila(resultado, "Tasa periódica anual")?.value),
      18,
    );
  });

  it("bloquea una tasa efectiva de −100 % (sin raíz real)", () => {
    const resultado = calcular({
      tasa: -100,
      tipoTasa: "efectiva-anual",
      periodicidad: "mensual",
    });

    expect(resultado.headline).toHaveLength(0);
    expect(resultado.warnings[0]?.severity).toBe("danger");
    expect(resultado.warnings[0]?.message).toContain("−100 %");
  });

  it("bloquea una tasa negativa absurda (por debajo de −100 %)", () => {
    const resultado = calcular({
      tasa: -150,
      tipoTasa: "efectiva-anual",
      periodicidad: "mensual",
    });

    expect(resultado.headline).toHaveLength(0);
    expect(resultado.warnings[0]?.severity).toBe("danger");
  });

  it("convierte tasas negativas válidas con advertencia", () => {
    // −10 % EA: (0,9)^(1/12) − 1 = −0,8726 % mensual.
    const resultado = calcular({
      tasa: -10,
      tipoTasa: "efectiva-anual",
      periodicidad: "mensual",
    });

    expect(Number(buscarHeadline(resultado, "Tasa efectiva anual (EA)")?.value)).toBe(-10);
    expect(
      resultado.warnings.some((advertencia) => advertencia.message.includes("negativa")),
    ).toBe(true);
    expect(
      resultado.headline.every((metrica) => Number.isFinite(Number(metrica.value))),
    ).toBe(true);
  });

  it("con tasa 0 % todas las equivalencias son 0 %", () => {
    const resultado = calcular({
      tasa: 0,
      tipoTasa: "efectiva-anual",
      periodicidad: "mensual",
    });

    expect(Number(buscarHeadline(resultado, "Tasa efectiva anual (EA)")?.value)).toBe(0);
    expect(Number(buscarHeadline(resultado, "Tasa nominal anual")?.value)).toBe(0);
    expect(resultado.warnings[0]?.severity).toBe("info");
  });

  it("el esquema rechaza tasas fuera del rango admitido", () => {
    expect(() =>
      schema.parse({ tasa: 20_000, tipoTasa: "efectiva-anual" }),
    ).toThrow();
  });
});
