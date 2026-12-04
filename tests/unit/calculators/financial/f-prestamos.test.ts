import { describe, expect, it } from "vitest";

import { prestamosCalculator } from "@/calculators/financial/prestamos";
import type { CalcResult } from "@/calculators/types";

import {
  buscarFila,
  buscarHeadline,
  contextoVacio,
  esperarPeso,
  esperarTasa,
} from "./f-helpers";

/**
 * Préstamos (`loan`).
 *
 * Los valores esperados se calcularon a mano con la anualidad vencida:
 *   cuota = P × i ÷ (1 − (1 + i)^−n)
 * y con la tabla de amortización documentada (interés redondeado HALF_UP al
 * peso, última cuota ajustada). La tolerancia es ±1 peso por cuota y ±2 pesos en
 * totales acumulados, porque el redondeo se propaga fila a fila.
 */

const schema = prestamosCalculator.schema;

function calcular(entrada: Record<string, unknown>): CalcResult {
  return prestamosCalculator.calculate(schema.parse(entrada), contextoVacio());
}

describe("prestamos (loan)", () => {
  it("calcula la cuota fija de 1.000.000 a 12 meses con 2 % mensual", () => {
    // cuota = 1.000.000 × 0,02 ÷ (1 − 1,02^−12) = 94.559,5966 → 94.560
    const resultado = calcular({
      monto: 1000000,
      tasa: 2,
      tipoTasa: "periodica-mensual",
      plazoMeses: 12,
      modalidad: "cuota-fija",
    });

    esperarPeso(Number(buscarHeadline(resultado, "Cuota mensual")?.value), 94560);
    esperarPeso(Number(buscarFila(resultado, "Total intereses")?.value), 134715, 2);
    esperarPeso(Number(buscarFila(resultado, "Total pagado")?.value), 1134715, 2);
    // total pagado = monto + intereses (los seguros son cero)
    expect(Number(buscarFila(resultado, "Total pagado")?.value)).toBe(1000000 + 134715);
    expect(resultado.warnings).toHaveLength(0);
  });

  it("convierte 24 % EA a tasa mensual y calcula 5.000.000 a 24 meses", () => {
    // i_mensual = (1 + 0,24)^(1/12) − 1 = 0,0180875825 (1,8088 %)
    // cuota = 5.000.000 × i ÷ (1 − (1 + i)^−24) = 258.662,8 → 258.663
    const resultado = calcular({
      monto: 5000000,
      tasa: 24,
      tipoTasa: "efectiva-anual",
      plazoMeses: 24,
      modalidad: "cuota-fija",
    });

    esperarPeso(Number(buscarHeadline(resultado, "Cuota mensual")?.value), 258663);
    esperarTasa(
      Number(buscarFila(resultado, "Tasa mensual equivalente")?.value),
      1.808758,
      3,
    );
    esperarTasa(
      Number(buscarFila(resultado, "Tasa efectiva anual equivalente")?.value),
      24,
      3,
    );
    esperarPeso(Number(buscarFila(resultado, "Total intereses")?.value), 1207919, 2);
    esperarPeso(Number(buscarFila(resultado, "Total pagado")?.value), 6207919, 2);
  });

  it("calcula abono constante a capital de 1.200.000 a 12 meses con 1,5 % mensual", () => {
    // Abono = 100.000/mes. Primera cuota = 100.000 + 18.000 = 118.000;
    // última cuota (ajuste) = 100.000 + 1.500 = 101.500.
    // Intereses = 1,5 % × (1.200.000 + 1.100.000 + ... + 100.000) = 117.000.
    const resultado = calcular({
      monto: 1200000,
      tasa: 1.5,
      tipoTasa: "periodica-mensual",
      plazoMeses: 12,
      modalidad: "abono-constante",
    });

    esperarPeso(Number(buscarHeadline(resultado, "Primera cuota")?.value), 118000);
    esperarPeso(Number(buscarFila(resultado, "Abono mensual a capital")?.value), 100000);
    esperarPeso(Number(buscarFila(resultado, "Última cuota (ajuste)")?.value), 101500);
    esperarPeso(Number(buscarFila(resultado, "Total intereses")?.value), 117000);
    esperarPeso(Number(buscarFila(resultado, "Total pagado")?.value), 1317000);
  });

  it("suma los seguros opcionales a la cuota y al total pagado", () => {
    // Cuota del crédito 10.000.000, 24 % EA, 36 meses: 380.381.
    // Seguro = 0,1 % del saldo + 5.000 fijo; interés total 3.693.692.
    const resultado = calcular({
      monto: 10000000,
      tasa: 24,
      tipoTasa: "efectiva-anual",
      plazoMeses: 36,
      modalidad: "cuota-fija",
      seguroVidaPorcentaje: 0.1,
      seguroMensual: 5000,
    });

    esperarPeso(
      Number(buscarHeadline(resultado, "Cuota mensual")?.value),
      395381,
      2,
    );
    esperarPeso(Number(buscarFila(resultado, "Total seguros")?.value), 384212, 2);
    esperarPeso(Number(buscarFila(resultado, "Total pagado")?.value), 14077904, 3);
  });

  it("acepta la tasa nominal anual repartiéndola en la capitalización", () => {
    // 12 % nominal con capitalización mensual = 1 % mensual:
    // cuota(1.200.000, 1 %, 12) = 106.618,55 → 106.619.
    const resultado = calcular({
      monto: 1200000,
      tasa: 12,
      tipoTasa: "nominal-anual",
      capitalizacion: "mensual",
      plazoMeses: 12,
    });

    esperarTasa(
      Number(buscarFila(resultado, "Tasa mensual equivalente")?.value),
      1,
      3,
    );
    esperarPeso(Number(buscarHeadline(resultado, "Cuota mensual")?.value), 106619);
  });

  it("maneja monto cero con una advertencia en lugar de NaN", () => {
    const resultado = calcular({ monto: 0, tasa: 2, plazoMeses: 12 });

    expect(resultado.warnings[0]?.severity).toBe("info");
    expect(resultado.headline[0]?.value).toBe(0);
    expect(resultado.breakdown).toHaveLength(0);
    expect(resultado.warnings[0]?.message).toContain("monto");
  });

  it("rechaza el plazo cero con un resultado vacío y advertencia de peligro", () => {
    const resultado = calcular({ monto: 1000000, tasa: 2, plazoMeses: 0 });

    expect(resultado.headline).toHaveLength(0);
    expect(resultado.breakdown).toHaveLength(0);
    expect(resultado.warnings[0]?.severity).toBe("danger");
    expect(resultado.warnings[0]?.message).toContain("al menos 1 mes");
  });

  it("rechaza tasas negativas sin producir Infinity", () => {
    const resultado = calcular({ monto: 1000000, tasa: -5, plazoMeses: 12 });

    expect(resultado.headline).toHaveLength(0);
    expect(resultado.warnings[0]?.severity).toBe("danger");
    expect(resultado.warnings[0]?.message).toContain("negativa");
  });

  it("calcula con tasa 0 % repartiendo el capital", () => {
    // 1.000.000 ÷ 12 = 83.333,33 → 83.333; sin intereses.
    const resultado = calcular({
      monto: 1000000,
      tasa: 0,
      tipoTasa: "periodica-mensual",
      plazoMeses: 12,
    });

    esperarPeso(Number(buscarHeadline(resultado, "Cuota mensual")?.value), 83333);
    esperarPeso(Number(buscarFila(resultado, "Total intereses")?.value), 0);
    esperarPeso(Number(buscarFila(resultado, "Total pagado")?.value), 1000000);
    expect(
      resultado.warnings.some((advertencia) => advertencia.message.includes("0 %")),
    ).toBe(true);
  });

  it("el esquema rechaza montos negativos", () => {
    expect(() =>
      schema.parse({ monto: -1, tasa: 2, plazoMeses: 12 }),
    ).toThrow();
  });
});
