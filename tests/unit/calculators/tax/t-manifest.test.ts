import { describe, expect, it } from "vitest";

import { taxCalculators } from "@/calculators/tax/manifest";

const EXPECTED_SLUGS = [
  "iva",
  "gmf-4x1000",
  "uvt-a-pesos",
  "pesos-a-uvt",
  "retencion-en-la-fuente",
];

const EXPECTED_ENGINE_KEYS = [
  "vat",
  "gmf",
  "uvt-to-cop",
  "cop-to-uvt",
  "withholding-tax",
];

describe("manifest de calculadoras tributarias", () => {
  it("registra las cinco calculadoras tributarias", () => {
    expect(taxCalculators.map((calculator) => calculator.slug)).toEqual(
      EXPECTED_SLUGS,
    );
    expect(taxCalculators.map((calculator) => calculator.engineKey)).toEqual(
      EXPECTED_ENGINE_KEYS,
    );
  });

  it("no repite slugs ni engineKeys", () => {
    const slugs = new Set(taxCalculators.map((calculator) => calculator.slug));
    const engineKeys = new Set(
      taxCalculators.map((calculator) => calculator.engineKey),
    );

    expect(slugs.size).toBe(taxCalculators.length);
    expect(engineKeys.size).toBe(taxCalculators.length);
  });

  it("todas las definiciones cumplen el contrato editorial mínimo", () => {
    for (const calculator of taxCalculators) {
      expect(calculator.category).toBe("tributaria");
      expect(calculator.name.length).toBeGreaterThan(0);
      expect(calculator.shortDescription.length).toBeGreaterThan(0);
      expect(calculator.intro.length).toBeGreaterThan(0);
      expect(calculator.heading?.length).toBeGreaterThan(0);
      expect(calculator.fields.length).toBeGreaterThan(0);
      expect(calculator.formulas.length).toBeGreaterThan(0);
      expect(calculator.examples.length).toBeGreaterThan(0);
      expect(calculator.faqs.length).toBeGreaterThanOrEqual(4);
      expect(calculator.sources.length).toBeGreaterThan(0);
      expect(calculator.lastReviewedAt).toBe("2026-12-03");
      expect(calculator.related.length).toBeGreaterThan(0);
    }
  });

  it("las calculadoras relacionadas no se auto-referencian", () => {
    for (const calculator of taxCalculators) {
      expect(calculator.related).not.toContain(calculator.slug);
    }
  });
});
