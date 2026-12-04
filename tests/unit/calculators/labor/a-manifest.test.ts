import { describe, expect, it } from "vitest";

import { laborCalculators } from "@/calculators/labor/manifest";

import { FIXTURE_LABEL, runWithFixtures } from "./a-fixtures";

/**
 * Integridad del manifest laboral del grupo A.
 * Los parámetros inyectados son HIPÓTESIS DE PRUEBA, no cifras oficiales.
 */

const SLUGS = [
  "liquidacion-laboral",
  "prima-de-servicios",
  "cesantias",
  "intereses-de-cesantias",
  "vacaciones",
  "horas-extras",
  "recargos-nocturnos",
  "recargos-dominicales-festivos",
];

const ENGINE_KEYS = [
  "labor-settlement",
  "service-bonus",
  "severance-fund",
  "severance-interest",
  "vacation",
  "overtime",
  "night-surcharge",
  "sunday-holiday-surcharge",
];

describe(`Manifest de calculadoras laborales (grupo A) — ${FIXTURE_LABEL}`, () => {
  it("registra las ocho calculadoras con sus slugs y engineKeys", () => {
    expect(laborCalculators).toHaveLength(8);
    expect(laborCalculators.map((item) => item.slug).sort()).toEqual([...SLUGS].sort());
    expect(laborCalculators.map((item) => item.engineKey).sort()).toEqual(
      [...ENGINE_KEYS].sort(),
    );
    expect(new Set(laborCalculators.map((item) => item.slug)).size).toBe(8);
    expect(new Set(laborCalculators.map((item) => item.engineKey)).size).toBe(8);
  });

  it("completa la documentación obligatoria de cada definición", () => {
    for (const calculator of laborCalculators) {
      expect(calculator.category).toBe("laboral");
      expect(calculator.name.length).toBeGreaterThan(0);
      expect(calculator.shortDescription.length).toBeGreaterThan(0);
      expect(calculator.intro.length).toBeGreaterThan(0);
      expect(calculator.heading?.length ?? 0).toBeGreaterThan(0);
      expect(calculator.icon.length).toBeGreaterThan(0);
      expect(calculator.lastReviewedAt).toBe("2026-12-03");
      expect(calculator.fields.length).toBeGreaterThan(0);
      expect(calculator.formulas.length).toBeGreaterThanOrEqual(2);
      expect(calculator.examples.length).toBeGreaterThanOrEqual(2);
      expect(calculator.faqs.length).toBeGreaterThanOrEqual(4);
      expect(calculator.sources.length).toBeGreaterThanOrEqual(2);
      expect(calculator.related.length).toBeGreaterThan(0);
    }
  });

  it("valida los inputs de cada ejemplo con el esquema Zod del motor", () => {
    for (const calculator of laborCalculators) {
      for (const example of calculator.examples) {
        expect(
          () => calculator.schema.parse(example.inputs),
          `${calculator.slug}: el ejemplo «${example.title}» no pasa el esquema.`,
        ).not.toThrow();
      }
    }
  });

  it("ejecuta cada ejemplo con parámetros de fixture sin bloquearse", () => {
    for (const calculator of laborCalculators) {
      for (const example of calculator.examples) {
        const result = runWithFixtures(calculator, example.inputs);
        expect(result.blocked, `${calculator.slug}: ejemplo bloqueado.`).toBeUndefined();
        expect(result.headline.length, `${calculator.slug}: sin encabezado.`).toBeGreaterThan(0);
        expect(result.summary?.length ?? 0).toBeGreaterThan(0);
      }
    }
  });
});
