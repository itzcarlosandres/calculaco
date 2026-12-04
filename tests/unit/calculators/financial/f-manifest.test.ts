import { describe, expect, it } from "vitest";

import { financialCalculators } from "@/calculators/financial/manifest";
import { ALL_CALCULATORS } from "@/calculators/registry";
import type { CalculatorCategory, FieldType } from "@/calculators/types";

/**
 * Integridad del manifest financiero.
 *
 * Verifica el contrato común de `calculators/types.ts` y la correspondencia
 * slug ↔ engineKey. Las calculadoras financieras no declaran parámetros legales
 * obligatorios (solo `descuentos` declara `iva-general` como opcional).
 */

const ESPERADAS: Array<{ slug: string; engineKey: string }> = [
  { slug: "porcentajes", engineKey: "percentages" },
  { slug: "prestamos", engineKey: "loan" },
  { slug: "simulador-de-cuotas", engineKey: "installment-simulator" },
  { slug: "interes-simple", engineKey: "simple-interest" },
  { slug: "interes-compuesto", engineKey: "compound-interest" },
  { slug: "conversor-de-tasas", engineKey: "rate-converter" },
  { slug: "ahorro", engineKey: "savings" },
  { slug: "amortizacion", engineKey: "amortization" },
  { slug: "descuentos", engineKey: "discounts" },
  { slug: "rentabilidad", engineKey: "profitability" },
  { slug: "inflacion", engineKey: "inflation" },
];

const TIPOS_DE_CAMPO: FieldType[] = [
  "currency",
  "number",
  "integer",
  "percent",
  "date",
  "select",
  "boolean",
];

const CATEGORIAS: CalculatorCategory[] = [
  "laboral",
  "financiera",
  "tributaria",
  "herramientas",
];

describe("manifest de calculadoras financieras", () => {
  it("registra las 11 calculadoras con sus engineKey", () => {
    expect(financialCalculators).toHaveLength(ESPERADAS.length);

    const pares = financialCalculators.map((calculadora) => ({
      slug: calculadora.slug,
      engineKey: calculadora.engineKey,
    }));
    expect(pares).toEqual(ESPERADAS);
  });

  it("mantiene slugs y engineKeys únicos", () => {
    const slugs = financialCalculators.map((calculadora) => calculadora.slug);
    const engineKeys = financialCalculators.map(
      (calculadora) => calculadora.engineKey,
    );
    expect(new Set(slugs).size).toBe(slugs.length);
    expect(new Set(engineKeys).size).toBe(engineKeys.length);
  });

  it("no duplica slugs ni engineKeys con el resto del registro", () => {
    const slugs = new Set<string>();
    const engineKeys = new Set<string>();
    for (const calculadora of ALL_CALCULATORS) {
      expect(slugs.has(calculadora.slug)).toBe(false);
      expect(engineKeys.has(calculadora.engineKey)).toBe(false);
      slugs.add(calculadora.slug);
      engineKeys.add(calculadora.engineKey);
    }
  });

  it("cumple el contrato de contenido de cada calculadora", () => {
    for (const calculadora of financialCalculators) {
      expect(calculadora.category).toBe("financiera");
      expect(CATEGORIAS).toContain(calculadora.category);
      expect(calculadora.name.length).toBeGreaterThan(0);
      expect(calculadora.shortDescription.length).toBeGreaterThan(20);
      expect(calculadora.intro.length).toBeGreaterThan(80);
      expect(Boolean(calculadora.heading)).toBe(true);
      expect(calculadora.icon.length).toBeGreaterThan(0);
      expect(calculadora.fields.length).toBeGreaterThan(0);
      expect(calculadora.formulas.length).toBeGreaterThanOrEqual(1);
      expect(calculadora.examples.length).toBeGreaterThanOrEqual(3);
      expect(calculadora.faqs.length).toBeGreaterThanOrEqual(4);
      expect(calculadora.sources.length).toBeGreaterThanOrEqual(1);
      expect(calculadora.lastReviewedAt).toBe("2026-12-03");
      expect(Array.isArray(calculadora.related)).toBe(true);
      expect(Array.isArray(calculadora.params)).toBe(true);
    }
  });

  it("declara campos con nombres únicos y tipos válidos", () => {
    for (const calculadora of financialCalculators) {
      const nombres = calculadora.fields.map((campo) => campo.name);
      expect(new Set(nombres).size).toBe(nombres.length);
      for (const campo of calculadora.fields) {
        expect(TIPOS_DE_CAMPO).toContain(campo.type);
        expect(campo.label.length).toBeGreaterThan(0);
        if (campo.type === "select") {
          expect(campo.options?.length ?? 0).toBeGreaterThan(0);
        }
      }
    }
  });

  it("solo descuentos declara un parámetro legal y es opcional", () => {
    const conParametros = financialCalculators.filter(
      (calculadora) => calculadora.params.length > 0,
    );
    expect(conParametros.map((calculadora) => calculadora.slug)).toEqual([
      "descuentos",
    ]);
    expect(conParametros[0]?.params[0]?.key).toBe("iva-general");
    expect(conParametros[0]?.params[0]?.required).toBe(false);
  });

  it("los ejemplos exponen entradas y resultados reproducibles", () => {
    for (const calculadora of financialCalculators) {
      for (const ejemplo of calculadora.examples) {
        expect(ejemplo.title.length).toBeGreaterThan(0);
        expect(Object.keys(ejemplo.inputs).length).toBeGreaterThan(0);
        expect(ejemplo.result.length).toBeGreaterThan(0);
      }
    }
  });

  it("las fórmulas documentan expresión y explicación", () => {
    for (const calculadora of financialCalculators) {
      for (const formula of calculadora.formulas) {
        expect(formula.title.length).toBeGreaterThan(0);
        expect(formula.expression.length).toBeGreaterThan(0);
        expect(formula.explanation.length).toBeGreaterThan(0);
      }
    }
  });

  it("las fuentes no inventan URLs: toda URL declarada es http(s)", () => {
    for (const calculadora of financialCalculators) {
      for (const fuente of calculadora.sources) {
        expect(fuente.label.length).toBeGreaterThan(0);
        if (fuente.url) {
          expect(fuente.url.startsWith("http://") || fuente.url.startsWith("https://")).toBe(
            true,
          );
        }
      }
    }
  });
});
