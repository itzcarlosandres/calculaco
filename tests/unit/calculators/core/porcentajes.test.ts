import { describe, expect, it } from "vitest";

import { porcentajesCalculator } from "@/calculators/financial/porcentajes";
import { parseMoneyInput } from "@/lib/money";

import { makeContext, TEST_AS_OF } from "./fixtures";

const ctx = makeContext(TEST_AS_OF, {});

function run(values: Record<string, unknown>) {
  const input = porcentajesCalculator.schema.parse(values);
  return porcentajesCalculator.calculate(input, ctx);
}

describe("calculadora de porcentajes (referencia)", () => {
  it("calcula X % de un valor", () => {
    const result = run({ mode: "porcentaje-de", a: 20, b: 150_000 });
    expect(result.headline[0]?.value).toBe(30_000);
    expect(result.summary).toContain("30.000");
  });

  it("calcula qué porcentaje representa una parte", () => {
    const result = run({ mode: "que-porcentaje", a: 45, b: 180 });
    expect(result.headline[0]?.value).toBe(25);
  });

  it("calcula la variación porcentual", () => {
    expect(run({ mode: "variacion", a: 80_000, b: 100_000 }).headline[0]?.value).toBe(25);
    expect(run({ mode: "variacion", a: 100_000, b: 80_000 }).headline[0]?.value).toBe(-20);
  });

  it("aplica un aumento o descuento", () => {
    expect(run({ mode: "aplicar-variacion", a: 25, b: 200_000 }).headline[0]?.value).toBe(250_000);
    expect(run({ mode: "aplicar-variacion", a: -15, b: 200_000 }).headline[0]?.value).toBe(170_000);
  });

  it("no divide por cero: devuelve advertencia en lugar de Infinity", () => {
    const parte = run({ mode: "que-porcentaje", a: 10, b: 0 });
    expect(parte.headline).toHaveLength(0);
    expect(parte.warnings[0]?.severity).toBe("danger");

    const variacion = run({ mode: "variacion", a: 0, b: 10 });
    expect(variacion.headline).toHaveLength(0);
    expect(variacion.warnings[0]?.severity).toBe("danger");
  });

  it("acepta importes ya normalizados por la Server Action", () => {
    // La acción normaliza "1.234.567" con parseMoneyInput antes de validar;
    // aquí comprobamos ambas piezas por separado.
    expect(parseMoneyInput("1.234.567")).toBe(1_234_567);

    const parsed = porcentajesCalculator.schema.parse({
      mode: "porcentaje-de",
      a: 10,
      b: parseMoneyInput("1.234.567"),
    });
    expect(Number(parsed.a)).toBe(10);
    expect(Number(parsed.b)).toBe(1_234_567);
  });

  it("el esquema rechaza texto con formato sin normalizar", () => {
    // Importante: el esquema no interpreta separadores de miles; eso lo hace
    // la acción de servidor. Si el navegador enviara el texto crudo, falla
    // explícitamente en lugar de calcular un número equivocado.
    const result = porcentajesCalculator.schema.safeParse({
      mode: "porcentaje-de",
      a: "10",
      b: "1.234.567",
    });
    expect(result.success).toBe(false);
  });

  it("rechaza valores no numéricos", () => {
    const result = porcentajesCalculator.schema.safeParse({
      mode: "porcentaje-de",
      a: "abc",
      b: 100,
    });
    expect(result.success).toBe(false);
  });
});
