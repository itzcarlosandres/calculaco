import { describe, expect, it } from "vitest";

import { descuentosCalculator } from "@/calculators/financial/descuentos";
import type { CalcResult } from "@/calculators/types";

import {
  buscarFila,
  buscarHeadline,
  contextoVacio,
  crearContexto,
  esperarPeso,
} from "./f-helpers";

/**
 * Descuentos (`discounts`).
 *
 * El IVA es opcional y solo se calcula si el usuario lo activa. Cuando usa la
 * tarifa general se resuelve el parámetro legal `iva-general`; si no está
 * verificado, el resultado se bloquea (no se asume el 19 %).
 */

const schema = descuentosCalculator.schema;

function calcular(entrada: Record<string, unknown>, params?: Record<string, number>): CalcResult {
  return descuentosCalculator.calculate(
    schema.parse(entrada),
    crearContexto({ params }),
  );
}

describe("descuentos (discounts)", () => {
  it("aplica 20 % más 10.000 de descuento fijo sobre 200.000", () => {
    // 200.000 × 20 % = 40.000; + 10.000 = 50.000; final = 150.000.
    const resultado = calcular({
      precio: 200000,
      descuentoPorcentaje: 20,
      descuentoValor: 10000,
      conIva: false,
    });

    esperarPeso(Number(buscarHeadline(resultado, "Precio final")?.value), 150000);
    esperarPeso(Number(buscarHeadline(resultado, "Ahorro por descuento")?.value), 50000);
    esperarPeso(Number(buscarFila(resultado, "Descuento total")?.value), 50000);
    expect(resultado.warnings).toHaveLength(0);
  });

  it("agrega IVA general verificado del 19 % sobre el precio ya descontado", () => {
    // Precio con descuento 150.000; IVA = 28.500; total = 178.500.
    const resultado = calcular(
      {
        precio: 200000,
        descuentoPorcentaje: 20,
        descuentoValor: 10000,
        conIva: true,
        tarifaIva: "general",
      },
      { "iva-general": 19 },
    );

    esperarPeso(Number(buscarHeadline(resultado, "Precio final")?.value), 178500);
    esperarPeso(Number(buscarHeadline(resultado, "IVA")?.value), 28500);
    esperarPeso(Number(buscarFila(resultado, "Precio con descuento")?.value), 150000);
  });

  it("bloquea el IVA general cuando el parámetro no está verificado", () => {
    const resultado = descuentosCalculator.calculate(
      schema.parse({
        precio: 200000,
        descuentoPorcentaje: 20,
        conIva: true,
        tarifaIva: "general",
      }),
      contextoVacio(),
    );

    expect(resultado.headline).toHaveLength(0);
    expect(resultado.blocked?.missingParams).toEqual(["iva-general"]);
    expect(resultado.blocked?.reason).toContain("No hay una tarifa general de IVA");
  });

  it("bloquea el IVA general cuando el parámetro está pendiente de revisión", () => {
    const resultado = descuentosCalculator.calculate(
      schema.parse({
        precio: 100000,
        conIva: true,
        tarifaIva: "general",
      }),
      crearContexto({ pendientes: ["iva-general"] }),
    );

    expect(resultado.blocked?.missingParams).toEqual(["iva-general"]);
    expect(resultado.blocked?.reason).toContain("pendiente de verificación");
  });

  it("usa la tarifa diferencial del 5 %", () => {
    // 100.000 − 15 % = 85.000; IVA 5 % = 4.250; total = 89.250.
    const resultado = calcular({
      precio: 100000,
      descuentoPorcentaje: 15,
      conIva: true,
      tarifaIva: "5",
    });

    esperarPeso(Number(buscarHeadline(resultado, "Precio final")?.value), 89250);
    esperarPeso(Number(buscarHeadline(resultado, "IVA")?.value), 4250);
  });

  it("usa una tarifa personalizada de IVA", () => {
    const resultado = calcular({
      precio: 100000,
      descuentoPorcentaje: 0,
      conIva: true,
      tarifaIva: "personalizada",
      tarifaIvaPersonalizada: 10,
    });

    esperarPeso(Number(buscarHeadline(resultado, "Precio final")?.value), 110000);
    expect(
      resultado.warnings.some((advertencia) =>
        advertencia.message.includes("personalizada"),
      ),
    ).toBe(true);
  });

  it("acepta el booleano como texto de formulario (stringbool)", () => {
    const resultado = calcular(
      {
        precio: 100000,
        conIva: "true",
        tarifaIva: "general",
      },
      { "iva-general": 19 },
    );

    esperarPeso(Number(buscarHeadline(resultado, "Precio final")?.value), 119000);
  });

  it("nunca deja el precio en negativo si el descuento supera el precio", () => {
    const resultado = calcular({
      precio: 100000,
      descuentoPorcentaje: 100,
      descuentoValor: 50000,
      conIva: false,
    });

    esperarPeso(Number(buscarHeadline(resultado, "Precio final")?.value), 0);
    esperarPeso(Number(buscarHeadline(resultado, "Ahorro por descuento")?.value), 100000);
    expect(resultado.warnings[0]?.severity).toBe("warning");
    expect(resultado.warnings[0]?.message).toContain("supera el precio");
  });

  it("avisa cuando no hay descuento", () => {
    const resultado = calcular({
      precio: 200000,
      descuentoPorcentaje: 0,
      descuentoValor: 0,
      conIva: false,
    });

    esperarPeso(Number(buscarHeadline(resultado, "Precio final")?.value), 200000);
    expect(
      resultado.warnings.some((advertencia) =>
        advertencia.message.includes("No ingresaste ningún descuento"),
      ),
    ).toBe(true);
  });

  it("con precio cero devuelve cero sin NaN", () => {
    const resultado = calcular({ precio: 0, descuentoPorcentaje: 20, conIva: false });

    expect(resultado.headline[0]?.value).toBe(0);
    expect(resultado.warnings[0]?.severity).toBe("info");
  });

  it("el esquema rechaza descuentos porcentuales mayores a 100 %", () => {
    expect(() =>
      schema.parse({ precio: 100000, descuentoPorcentaje: 150 }),
    ).toThrow();
  });
});
