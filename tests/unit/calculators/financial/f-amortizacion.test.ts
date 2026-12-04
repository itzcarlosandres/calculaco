import { describe, expect, it } from "vitest";

import { amortizacionCalculator } from "@/calculators/financial/amortizacion";
import type { CalcResult } from "@/calculators/types";

import {
  buscarHeadline,
  contextoVacio,
  esperarGraficoCoherente,
  esperarPeso,
} from "./f-helpers";

/**
 * Tabla de amortización (`amortization`).
 *
 * La tabla debe cuadrar: la suma de abonos a capital es el monto (la última
 * cuota ajusta el saldo a cero) y total pagado = monto + intereses. La
 * tolerancia de ±2 pesos absorbe el redondeo HALF_UP propagado por las filas.
 */

const schema = amortizacionCalculator.schema;

function calcular(entrada: Record<string, unknown>): CalcResult {
  return amortizacionCalculator.calculate(schema.parse(entrada), contextoVacio());
}

function filaPeriodo(resultado: CalcResult, periodo: number) {
  return resultado.breakdown.find((fila) => fila.label === `Periodo ${periodo}`);
}

describe("amortizacion (amortization)", () => {
  it("genera la tabla de 1.200.000 a 12 meses con 1 % mensual", () => {
    // cuota = 1.200.000 × 0,01 ÷ (1 − 1,01^−12) = 106.618,55 → 106.619.
    const resultado = calcular({
      monto: 1200000,
      tasa: 1,
      tipoTasa: "periodica-mensual",
      plazoMeses: 12,
      modalidad: "cuota-fija",
    });

    esperarPeso(Number(buscarHeadline(resultado, "Cuota mensual")?.value), 106619);
    esperarPeso(Number(buscarHeadline(resultado, "Total intereses")?.value), 79423, 2);
    esperarPeso(Number(buscarHeadline(resultado, "Total pagado")?.value), 1279423, 2);
    // La tabla cierra: total pagado − intereses = monto (abonos = capital).
    expect(
      Number(buscarHeadline(resultado, "Total pagado")?.value) -
        Number(buscarHeadline(resultado, "Total intereses")?.value),
    ).toBe(1200000);
    // 2 filas de resumen + 12 periodos + 2 totales.
    expect(resultado.breakdown).toHaveLength(16);
    expect(filaPeriodo(resultado, 12)?.value).toBeDefined();
    expect(String(filaPeriodo(resultado, 12)?.note)).toContain("Saldo");
    esperarGraficoCoherente(resultado);
    expect(resultado.chart?.labels).toHaveLength(12);
    expect(resultado.chart?.series[0]?.data.at(-1)).toBe(0);
  });

  it("genera la tabla con abono constante a capital y 1,5 % mensual", () => {
    // Abono = 100.000/mes. Primera cuota = 118.000; última = 101.500.
    const resultado = calcular({
      monto: 1200000,
      tasa: 1.5,
      tipoTasa: "periodica-mensual",
      plazoMeses: 12,
      modalidad: "abono-constante",
    });

    esperarPeso(Number(buscarHeadline(resultado, "Primera cuota")?.value), 118000);
    esperarPeso(Number(filaPeriodo(resultado, 12)?.value), 101500);
    esperarPeso(Number(buscarHeadline(resultado, "Total intereses")?.value), 117000);
    expect(resultado.chart?.series[0]?.data.at(-1)).toBe(0);
  });

  it("genera 60 periodos para 2.000.000 al 12 % EA", () => {
    // i = 0,9489 % mensual; cuota = 43.871; intereses = 632.290.
    const resultado = calcular({
      monto: 2000000,
      tasa: 12,
      tipoTasa: "efectiva-anual",
      plazoMeses: 60,
      modalidad: "cuota-fija",
    });

    esperarPeso(Number(buscarHeadline(resultado, "Cuota mensual")?.value), 43871);
    esperarPeso(Number(buscarHeadline(resultado, "Total intereses")?.value), 632290, 2);
    esperarPeso(Number(buscarHeadline(resultado, "Total pagado")?.value), 2632290, 2);
    expect(resultado.chart?.labels).toHaveLength(60);
    expect(resultado.chart?.labels.at(-1)).toBe("Periodo 60");
    expect(resultado.chart?.series[0]?.data.at(-1)).toBe(0);
  });

  it("limita la tabla a 360 periodos y muestrea el gráfico", () => {
    const resultado = calcular({
      monto: 1000000,
      tasa: 1,
      tipoTasa: "periodica-mensual",
      plazoMeses: 360,
      modalidad: "cuota-fija",
    });

    // 2 filas de resumen + 360 periodos + 2 totales.
    expect(resultado.breakdown).toHaveLength(364);
    expect(filaPeriodo(resultado, 360)?.value).toBeDefined();
    // El gráfico se muestrea a 60 puntos como máximo.
    expect(resultado.chart?.labels.length).toBeLessThanOrEqual(60);
    expect(resultado.chart?.labels.at(-1)).toBe("Periodo 360");
    esperarGraficoCoherente(resultado);
    expect(
      resultado.notes.some((nota) => nota.includes("360 periodos")),
    ).toBe(true);
  });

  it("el esquema rechaza más de 360 periodos", () => {
    expect(() =>
      schema.parse({
        monto: 1000000,
        tasa: 1,
        plazoMeses: 361,
      }),
    ).toThrow();
  });

  it("no devuelve NaN con monto cero y avisa", () => {
    const resultado = calcular({ monto: 0, tasa: 1, plazoMeses: 12 });

    expect(resultado.headline[0]?.value).toBe(0);
    expect(resultado.warnings[0]?.severity).toBe("info");
  });

  it("bloquea el plazo cero", () => {
    const resultado = calcular({ monto: 1000000, tasa: 1, plazoMeses: 0 });

    expect(resultado.headline).toHaveLength(0);
    expect(resultado.warnings[0]?.severity).toBe("danger");
  });

  it("bloquea tasas negativas", () => {
    const resultado = calcular({ monto: 1000000, tasa: -2, plazoMeses: 12 });

    expect(resultado.headline).toHaveLength(0);
    expect(resultado.warnings[0]?.severity).toBe("danger");
  });

  it("con tasa 0 % la tabla reparte el capital sin intereses", () => {
    // 1.200.000 ÷ 12 = 100.000 exactos por cuota.
    const resultado = calcular({
      monto: 1200000,
      tasa: 0,
      tipoTasa: "periodica-mensual",
      plazoMeses: 12,
    });

    esperarPeso(Number(buscarHeadline(resultado, "Cuota mensual")?.value), 100000);
    esperarPeso(Number(buscarHeadline(resultado, "Total intereses")?.value), 0);
    esperarPeso(Number(buscarHeadline(resultado, "Total pagado")?.value), 1200000);
  });
});
