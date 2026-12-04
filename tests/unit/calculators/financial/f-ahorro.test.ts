import { describe, expect, it } from "vitest";

import { ahorroCalculator } from "@/calculators/financial/ahorro";
import type { CalcResult } from "@/calculators/types";

import {
  buscarHeadline,
  contextoVacio,
  esperarPeso,
} from "./f-helpers";

/**
 * Ahorro (`savings`): valor futuro de una anualidad vencida.
 *
 *   F = C₀ × (1 + i)^n + A × ((1 + i)^n − 1) ÷ i
 *
 * i = (1 + EA)^(1/12) − 1 cuando la tasa es efectiva anual. Los valores están
 * verificados a mano y la tolerancia es ±1 peso por el redondeo HALF_UP.
 */

const schema = ahorroCalculator.schema;

function calcular(entrada: Record<string, unknown>): CalcResult {
  return ahorroCalculator.calculate(schema.parse(entrada), contextoVacio());
}

describe("ahorro (savings)", () => {
  it("500.000 mensuales al 12 % EA durante 12 meses", () => {
    // i = (1,12)^(1/12) − 1 = 0,009488793.
    // F = 500.000 × (1,12 − 1) ÷ 0,009488793 = 500.000 × 12,646498 = 6.323.249.
    const resultado = calcular({
      aporteMensual: 500000,
      tasa: 12,
      tipoTasa: "efectiva-anual",
      plazoMeses: 12,
    });

    esperarPeso(Number(buscarHeadline(resultado, "Monto final ahorrado")?.value), 6323249);
    esperarPeso(Number(buscarHeadline(resultado, "Total aportado")?.value), 6000000);
    esperarPeso(Number(buscarHeadline(resultado, "Intereses ganados")?.value), 323249);
  });

  it("1.000.000 inicial más 200.000 mensuales al 1 % mensual", () => {
    // Capital: 1.000.000 × 1,01^12 = 1.126.825,03.
    // Aportes: 200.000 × ((1,01^12 − 1) ÷ 0,01) = 2.536.500,60.
    // Total = 3.663.325,63 → 3.663.326; aportado = 3.400.000.
    const resultado = calcular({
      aporteInicial: 1000000,
      aporteMensual: 200000,
      tasa: 1,
      tipoTasa: "periodica-mensual",
      plazoMeses: 12,
    });

    esperarPeso(Number(buscarHeadline(resultado, "Monto final ahorrado")?.value), 3663326);
    esperarPeso(Number(buscarHeadline(resultado, "Total aportado")?.value), 3400000);
    esperarPeso(Number(buscarHeadline(resultado, "Intereses ganados")?.value), 263326);
  });

  it("300.000 mensuales al 0 % durante 12 meses", () => {
    const resultado = calcular({
      aporteMensual: 300000,
      tasa: 0,
      tipoTasa: "efectiva-anual",
      plazoMeses: 12,
    });

    esperarPeso(Number(buscarHeadline(resultado, "Monto final ahorrado")?.value), 3600000);
    esperarPeso(Number(buscarHeadline(resultado, "Intereses ganados")?.value), 0);
    expect(
      resultado.warnings.some((advertencia) => advertencia.message.includes("0 %")),
    ).toBe(true);
  });

  it("con tasa negativa el monto final es menor que lo aportado", () => {
    // i = −1 % mensual. FV de 100.000/mes por 12 meses:
    // 100.000 × ((0,99^12 − 1) ÷ −0,01) = 100.000 × 11,361512 = 1.136.151.
    const resultado = calcular({
      aporteMensual: 100000,
      tasa: -1,
      tipoTasa: "periodica-mensual",
      plazoMeses: 12,
    });

    const final = Number(buscarHeadline(resultado, "Monto final ahorrado")?.value);
    esperarPeso(final, 1136151, 2);
    expect(final).toBeLessThan(1200000);
    expect(
      resultado.warnings.some((advertencia) => advertencia.message.includes("negativa")),
    ).toBe(true);
  });

  it("bloquea el plazo de 0 meses", () => {
    const resultado = calcular({
      aporteMensual: 100000,
      tasa: 5,
      plazoMeses: 0,
    });

    expect(resultado.headline).toHaveLength(0);
    expect(resultado.warnings[0]?.severity).toBe("danger");
  });

  it("avisa cuando no hay aportes", () => {
    const resultado = calcular({
      aporteInicial: 0,
      aporteMensual: 0,
      tasa: 5,
      plazoMeses: 12,
    });

    expect(resultado.headline[0]?.value).toBe(0);
    expect(resultado.warnings[0]?.severity).toBe("info");
  });

  it("con plazo de un mes el aporte mensual no alcanza a generar interés", () => {
    // El aporte inicial sí capitaliza un mes: 100.000 × (1 + 0,009488793) = 100.949.
    // El aporte mensual se consigna al final del mes y no genera interés: 50.000.
    const resultado = calcular({
      aporteInicial: 100000,
      aporteMensual: 50000,
      tasa: 12,
      tipoTasa: "efectiva-anual",
      plazoMeses: 1,
    });

    esperarPeso(Number(buscarHeadline(resultado, "Monto final ahorrado")?.value), 150949);
  });

  it("el esquema rechaza plazos negativos", () => {
    expect(() =>
      schema.parse({ aporteMensual: 100000, tasa: 5, plazoMeses: -1 }),
    ).toThrow();
  });
});
