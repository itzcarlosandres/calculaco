import { describe, expect, it } from "vitest";

import {
  reglaDeTresCalculator,
  solveRuleOfThree,
} from "@/calculators/general/regla-de-tres";

import { testContext } from "./helpers";

describe("regla de tres", () => {
  it("resuelve una regla de tres directa", () => {
    const resultado = solveRuleOfThree("directa", 2, 6, 10);

    expect(resultado.ok).toBe(true);
    if (resultado.ok) {
      expect(resultado.value).toBe(30);
      expect(resultado.value).toBe((6 * 10) / 2);
      expect(resultado.divisor).toBe(2);
    }
  });

  it("resuelve una regla de tres inversa", () => {
    const resultado = solveRuleOfThree("inversa", 2, 6, 4);

    expect(resultado.ok).toBe(true);
    if (resultado.ok) {
      expect(resultado.value).toBe(3);
      expect(resultado.divisor).toBe(4);
    }
  });

  it("detecta la división por cero en la regla directa", () => {
    const resultado = solveRuleOfThree("directa", 0, 6, 10);

    expect(resultado.ok).toBe(false);
    if (!resultado.ok) {
      expect(resultado.message).toContain("A no puede ser cero");
    }
  });

  it("detecta la división por cero en la regla inversa", () => {
    const resultado = solveRuleOfThree("inversa", 2, 6, 0);

    expect(resultado.ok).toBe(false);
    if (!resultado.ok) {
      expect(resultado.message).toContain("C no puede ser cero");
    }
  });

  it("no devuelve NaN ni Infinity cuando la división no está definida", () => {
    const directaCero = reglaDeTresCalculator.calculate(
      { tipo: "directa", a: 0, b: 6, c: 10 },
      testContext(),
    );
    const inversaCero = reglaDeTresCalculator.calculate(
      { tipo: "inversa", a: 2, b: 6, c: 0 },
      testContext(),
    );

    expect(directaCero.headline).toHaveLength(0);
    expect(directaCero.warnings[0]?.severity).toBe("danger");
    expect(inversaCero.headline).toHaveLength(0);
    expect(inversaCero.warnings[0]?.severity).toBe("danger");
    for (const metric of [...directaCero.headline, ...inversaCero.headline]) {
      expect(typeof metric.value === "number" && Number.isFinite(metric.value)).toBe(
        true,
      );
    }
  });

  it("entrega la incógnita y la comprobación en el resultado", () => {
    const resultado = reglaDeTresCalculator.calculate(
      { tipo: "directa", a: 2, b: 6, c: 10 },
      testContext(),
    );

    expect(resultado.headline[0]?.value).toBe(30);
    expect(resultado.breakdown.map((row) => row.label)).toContain(
      "Comprobación",
    );
    expect(resultado.summary).toContain("Regla de tres directa");
  });

  it("admite números negativos y coacciona los valores del formulario", () => {
    const { schema } = reglaDeTresCalculator;

    const parseado = schema.safeParse({
      tipo: "directa",
      a: "-2",
      b: "6",
      c: "10",
    });

    expect(parseado.success).toBe(true);
    if (parseado.success) {
      expect(parseado.data.a).toBe(-2);
      const resultado = solveRuleOfThree(
        parseado.data.tipo,
        parseado.data.a,
        parseado.data.b,
        parseado.data.c,
      );
      expect(resultado.ok && resultado.value).toBe(-30);
    }
  });

  it("valida el tipo de proporcionalidad y los valores no finitos", () => {
    const { schema } = reglaDeTresCalculator;

    expect(
      schema.safeParse({ tipo: "compuesta", a: 1, b: 2, c: 3 }).success,
    ).toBe(false);
    expect(
      schema.safeParse({
        tipo: "directa",
        a: Number.POSITIVE_INFINITY,
        b: 2,
        c: 3,
      }).success,
    ).toBe(false);
  });
});
