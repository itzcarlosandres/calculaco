import { describe, expect, it } from "vitest";

import {
  addPct,
  formatCop,
  parseMoneyInput,
  pctOf,
  roundPeso,
  roundTo,
  sumMoney,
} from "@/lib/money";

describe("redondeo monetario", () => {
  it("redondea HALF_UP al peso", () => {
    expect(roundPeso(1_000.4)).toBe(1_000);
    expect(roundPeso(1_000.5)).toBe(1_001);
    expect(roundPeso(1_000.4999)).toBe(1_000);
    expect(roundPeso(-2.5)).toBe(-3);
    expect(roundPeso(-2.4)).toBe(-2);
  });

  it("redondea a N decimales", () => {
    expect(roundTo(1.005, 2)).toBe(1.01);
    expect(roundTo(2.675, 2)).toBe(2.68);
    expect(roundTo(0.123456, 4)).toBe(0.1235);
  });

  it("evita el arrastre binario en operaciones con porcentajes", () => {
    // 0.1 + 0.2 !== 0.3 en coma flotante; aquí no debe aparecer 0.30000000000000004
    expect(pctOf(0.1 + 0.2, 100)).toBe(0);
    expect(roundTo(pctOf(1_000_000, 8.5), 2)).toBe(85_000);
    expect(roundTo(19.99 * 3, 2)).toBe(59.97);
  });

  it("aplica y suma porcentajes", () => {
    expect(addPct(1_000_000, 25)).toBe(1_250_000);
    expect(pctOf(1_423_500, 4)).toBe(56_940);
    expect(sumMoney([100.4, 200.4, 300.4])).toBe(601.2);
  });

  it("maneja valores no finitos sin producir NaN", () => {
    expect(roundPeso(Number.NaN)).toBe(0);
    expect(roundPeso(Number.POSITIVE_INFINITY)).toBe(0);
  });
});

describe("parseMoneyInput", () => {
  it("interpreta el formato colombiano", () => {
    expect(parseMoneyInput("1.234.567")).toBe(1_234_567);
    expect(parseMoneyInput("1.234.567,89")).toBe(1_234_567.89);
    expect(parseMoneyInput("$ 1.234.567")).toBe(1_234_567);
    expect(parseMoneyInput("1.234.567,89 COP")).toBe(1_234_567.89);
  });

  it("interpreta el formato con coma de miles", () => {
    expect(parseMoneyInput("1,234,567.89")).toBe(1_234_567.89);
    expect(parseMoneyInput("1,234,567")).toBe(1_234_567);
  });

  it("acepta números simples y negativos", () => {
    expect(parseMoneyInput("1500")).toBe(1_500);
    expect(parseMoneyInput("-50.000")).toBe(-50_000);
    expect(parseMoneyInput(2_500_000)).toBe(2_500_000);
    expect(parseMoneyInput("12,5")).toBe(12.5);
    expect(parseMoneyInput("12.5")).toBe(12.5);
  });

  it("rechaza entradas inválidas", () => {
    expect(parseMoneyInput("")).toBeNull();
    expect(parseMoneyInput("   ")).toBeNull();
    expect(parseMoneyInput("abc")).toBeNull();
    expect(parseMoneyInput("-")).toBeNull();
  });
});

describe("formato de moneda", () => {
  it("formatea pesos sin decimales con es-CO", () => {
    const formatted = formatCop(1_234_567);
    // Intl puede usar espacio duro o no separable según la versión de ICU.
    expect(formatted.replace(/\s/g, " ")).toBe("$ 1.234.567");
  });

  it("no produce NaN cuando el valor no es finito", () => {
    expect(formatCop(Number.NaN)).toContain("0");
  });
});
