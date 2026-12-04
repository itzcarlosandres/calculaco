import { describe, expect, it } from "vitest";

import { ivaCalculator } from "@/calculators/tax/iva";

import { makeContext, TEST_AS_OF } from "./fixtures";

const ctx = makeContext(TEST_AS_OF, { "iva-general": 19 });

describe("calculadora de IVA (referencia)", () => {
  it("agrega el IVA del 19 % a un valor sin impuesto", () => {
    const input = ivaCalculator.schema.parse({
      monto: 100_000,
      modo: "agregar",
      tarifa: "general",
    });
    const result = ivaCalculator.calculate(input, ctx);

    expect(result.blocked).toBeUndefined();
    const total = result.headline.find((metric) => metric.label === "Total con IVA");
    expect(total?.value).toBe(119_000);

    const base = result.breakdown.find((row) =>
      row.label.startsWith("Valor sin IVA"),
    );
    expect(base?.value).toBe(100_000);

    const iva = result.breakdown.find((row) => row.label.startsWith("IVA"));
    expect(iva?.value).toBe(19_000);
  });

  it("extrae el IVA de un precio final", () => {
    const input = ivaCalculator.schema.parse({
      monto: 119_000,
      modo: "extraer",
      tarifa: "general",
    });
    const result = ivaCalculator.calculate(input, ctx);

    const base = result.breakdown.find((row) =>
      row.label.startsWith("Valor sin IVA"),
    );
    expect(base?.value).toBe(100_000);
    const iva = result.breakdown.find((row) => row.label.startsWith("IVA"));
    expect(iva?.value).toBe(19_000);
  });

  it("aplica la tarifa diferencial del 5 %", () => {
    const input = ivaCalculator.schema.parse({
      monto: 200_000,
      modo: "calcular",
      tarifa: "5",
    });
    const result = ivaCalculator.calculate(input, ctx);
    expect(result.headline[0]?.value).toBe(10_000);
  });

  it("bloquea el resultado si la tarifa general no está verificada", () => {
    const pendingCtx = makeContext(TEST_AS_OF, { "iva-general": null });
    const input = ivaCalculator.schema.parse({
      monto: 100_000,
      modo: "agregar",
      tarifa: "general",
    });
    const result = ivaCalculator.calculate(input, pendingCtx);

    expect(result.blocked).toBeDefined();
    expect(result.blocked?.missingParams).toContain("iva-general");
    expect(result.headline).toHaveLength(0);
  });

  it("no bloquea si el usuario elige una tarifa explícita", () => {
    const pendingCtx = makeContext(TEST_AS_OF, {});
    const input = ivaCalculator.schema.parse({
      monto: 100_000,
      modo: "agregar",
      tarifa: "5",
    });
    const result = ivaCalculator.calculate(input, pendingCtx);
    expect(result.blocked).toBeUndefined();
    expect(result.headline[0]?.value).toBe(105_000);
  });

  it("redondea el IVA al peso (HALF_UP)", () => {
    const input = ivaCalculator.schema.parse({
      monto: 1_234.5,
      modo: "calcular",
      tarifa: "personalizada",
      tarifaPersonalizada: 19,
    });
    const result = ivaCalculator.calculate(input, ctx);
    // 1.234,5 × 19 % = 234,555 → 235
    expect(result.headline[0]?.value).toBe(235);
  });

  it("advierte cuando la tarifa personalizada no es estándar", () => {
    const input = ivaCalculator.schema.parse({
      monto: 100_000,
      modo: "agregar",
      tarifa: "personalizada",
      tarifaPersonalizada: 12,
    });
    const result = ivaCalculator.calculate(input, ctx);
    expect(result.warnings.length).toBeGreaterThan(0);
    expect(result.headline[0]?.value).toBe(112_000);
  });
});
