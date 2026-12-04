import { describe, expect, it } from "vitest";

import { generalCalculators } from "@/calculators/general/manifest";
import type { AnyCalculatorDefinition } from "@/calculators/types";

import { testContext } from "./helpers";

/**
 * Contrato común de las 6 herramientas generales: documentación obligatoria,
 * registro en el manifest y resultados finitos (sin NaN ni Infinity).
 */

const SAMPLE_INPUTS: Record<string, Record<string, unknown>> = {
  edad: { fechaNacimiento: "1990-05-15" },
  "dias-entre-fechas": {
    fechaInicio: "2026-01-01",
    fechaFin: "2026-12-31",
    conteo: "exclusivo",
  },
  "dias-habiles": {
    modo: "contar",
    fechaInicio: "2026-01-01",
    fechaFin: "2026-01-31",
  },
  "festivos-colombianos": { anio: 2026 },
  "conversor-de-unidades": {
    categoria: "longitud",
    valor: 1,
    unidadOrigen: "m",
    unidadDestino: "km",
  },
  "regla-de-tres": { tipo: "directa", a: 2, b: 6, c: 10 },
};

const EXPECTED: Array<{ slug: string; engineKey: string }> = [
  { slug: "edad", engineKey: "age" },
  { slug: "dias-entre-fechas", engineKey: "date-difference" },
  { slug: "dias-habiles", engineKey: "business-days" },
  { slug: "festivos-colombianos", engineKey: "colombian-holidays" },
  { slug: "conversor-de-unidades", engineKey: "unit-converter" },
  { slug: "regla-de-tres", engineKey: "rule-of-three" },
];

function numericValues(result: ReturnType<AnyCalculatorDefinition["calculate"]>): number[] {
  const values: number[] = [];
  for (const metric of result.headline) {
    if (typeof metric.value === "number") values.push(metric.value);
  }
  for (const row of result.breakdown) {
    if (typeof row.value === "number") values.push(row.value);
  }
  return values;
}

describe("contrato de herramientas generales", () => {
  it("registra exactamente las 6 herramientas con sus engineKey", () => {
    expect(generalCalculators.map(({ slug, engineKey }) => ({ slug, engineKey }))).toEqual(
      EXPECTED,
    );
  });

  it("no repite slugs ni engineKeys", () => {
    const slugs = generalCalculators.map((calculator) => calculator.slug);
    const engineKeys = generalCalculators.map((calculator) => calculator.engineKey);

    expect(new Set(slugs).size).toBe(slugs.length);
    expect(new Set(engineKeys).size).toBe(engineKeys.length);
  });

  it("todas pertenecen a la categoría herramientas y están revisadas", () => {
    for (const calculator of generalCalculators) {
      expect(calculator.category).toBe("herramientas");
      expect(calculator.lastReviewedAt).toBe("2026-12-03");
      expect(calculator.intro.length).toBeGreaterThan(40);
      expect(calculator.heading?.length ?? 0).toBeGreaterThan(10);
      expect(calculator.shortDescription.length).toBeGreaterThan(20);
    }
  });

  it("todas documentan fórmulas, ejemplos, FAQ (4+) y fuentes", () => {
    for (const calculator of generalCalculators) {
      expect(calculator.formulas.length).toBeGreaterThanOrEqual(1);
      expect(calculator.examples.length).toBeGreaterThanOrEqual(1);
      expect(calculator.faqs.length).toBeGreaterThanOrEqual(4);
      expect(calculator.sources.length).toBeGreaterThanOrEqual(1);
      for (const formula of calculator.formulas) {
        expect(formula.title.length).toBeGreaterThan(0);
        expect(formula.expression.length).toBeGreaterThan(0);
        expect(formula.explanation.length).toBeGreaterThan(0);
      }
      for (const faq of calculator.faqs) {
        expect(faq.question.length).toBeGreaterThan(0);
        expect(faq.answer.length).toBeGreaterThan(0);
      }
    }
  });

  it("todas declaran relacionadas distintas de sí mismas", () => {
    for (const calculator of generalCalculators) {
      expect(calculator.related.length).toBeGreaterThanOrEqual(1);
      expect(calculator.related).not.toContain(calculator.slug);
      for (const related of calculator.related) {
        expect(related.length).toBeGreaterThan(0);
      }
    }
  });

  it("el esquema acepta entradas de ejemplo y el motor devuelve números finitos", () => {
    const context = testContext();

    for (const calculator of generalCalculators) {
      const sample = SAMPLE_INPUTS[calculator.slug];
      expect(sample, `falta muestra para ${calculator.slug}`).toBeDefined();

      const parsed = calculator.schema.safeParse(sample);
      expect(
        parsed.success,
        `el esquema de ${calculator.slug} rechazó la muestra`,
      ).toBe(true);
      if (!parsed.success) continue;

      const result = calculator.calculate(parsed.data, context);
      expect(result.blocked).toBeUndefined();
      expect(result.headline.length).toBeGreaterThan(0);
      expect(result.warnings.every((warning) => warning.message.length > 0)).toBe(
        true,
      );

      for (const value of numericValues(result)) {
        expect(Number.isFinite(value)).toBe(true);
      }
    }
  });

  it("no declara parámetros legales obligatorios (son herramientas de utilidad)", () => {
    for (const calculator of generalCalculators) {
      expect(calculator.params).toEqual([]);
    }
  });
});
