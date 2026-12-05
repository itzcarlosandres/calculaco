import { describe, expect, it } from "vitest";

import { ALL_CALCULATORS, REGISTERED_ENGINE_KEYS, REGISTERED_SLUGS } from "@/calculators/registry";
import { CALCULATOR_CATEGORIES } from "@/calculators/types";

/**
 * Pruebas de contrato del catálogo completo.
 *
 * Verifican que las 38 calculadoras cumplan los requisitos documentados en
 * docs/CALCULATORS.md: contenido editorial obligatorio, parámetros dentro del
 * catálogo congelado, slugs y claves únicas, y relacionadas resolubles.
 */

const FROZEN_PARAMETER_KEYS = new Set([
  "smmlv",
  "auxilio-transporte",
  "auxilio-transporte-umbral-smmlv",
  "salario-integral-recargo",
  "prima-dias",
  "cesantias-dias",
  "vacaciones-dias",
  "intereses-cesantias",
  "salud-empleado",
  "salud-empleador",
  "pension-empleado",
  "pension-empleador",
  "fsp-empleado",
  "arl-clase-1",
  "arl-clase-2",
  "arl-clase-3",
  "arl-clase-4",
  "arl-clase-5",
  "caja-compensacion",
  "sena",
  "icbf",
  "incapacidad-porcentaje-1-90",
  "incapacidad-porcentaje-91-180",
  "jornada-semanal-horas",
  "recargo-nocturno",
  "recargo-dominical-festivo",
  "hora-extra-diurna",
  "hora-extra-nocturna",
  "hora-extra-dominical-diurna",
  "hora-extra-dominical-nocturna",
  "uvt",
  "iva-general",
  "gmf",
]);

const CATEGORY_SLUGS = new Set(CALCULATOR_CATEGORIES.map((category) => category.slug));

describe("catálogo de calculadoras", () => {
  it("contiene las 38 herramientas del encargo", () => {
    expect(ALL_CALCULATORS.length).toBe(38);
  });

  it("no repite slugs ni claves de motor", () => {
    expect(new Set(REGISTERED_SLUGS).size).toBe(REGISTERED_SLUGS.length);
    expect(new Set(REGISTERED_ENGINE_KEYS).size).toBe(REGISTERED_ENGINE_KEYS.length);
  });

  it("usa categorías válidas", () => {
    for (const calculator of ALL_CALCULATORS) {
      expect(CATEGORY_SLUGS.has(calculator.category), calculator.slug).toBe(true);
    }
  });

  it("presenta el contenido editorial obligatorio", () => {
    const problems: string[] = [];

    for (const calculator of ALL_CALCULATORS) {
      const slug = calculator.slug;

      if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) problems.push(`${slug}: slug inválido`);
      if (calculator.name.trim().length < 8) problems.push(`${slug}: nombre demasiado corto`);
      if (calculator.shortDescription.trim().length < 20)
        problems.push(`${slug}: descripción corta insuficiente`);
      if (calculator.intro.trim().length < 60)
        problems.push(`${slug}: intro insuficiente`);
      if (!calculator.icon) problems.push(`${slug}: falta icono`);
      if (calculator.fields.length === 0) problems.push(`${slug}: sin campos`);
      if (calculator.formulas.length === 0) problems.push(`${slug}: sin fórmulas documentadas`);
      if (calculator.examples.length === 0) problems.push(`${slug}: sin ejemplos`);
      if (calculator.faqs.length < 3) problems.push(`${slug}: menos de 3 preguntas frecuentes`);
      if (calculator.sources.length === 0) problems.push(`${slug}: sin fuentes`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(calculator.lastReviewedAt))
        problems.push(`${slug}: lastReviewedAt inválido`);
    }

    expect(problems).toEqual([]);
  });

  it("declara solo parámetros legales del catálogo congelado", () => {
    const unknown: string[] = [];
    for (const calculator of ALL_CALCULATORS) {
      for (const requirement of calculator.params) {
        if (!FROZEN_PARAMETER_KEYS.has(requirement.key)) {
          unknown.push(`${calculator.slug}: ${requirement.key}`);
        }
      }
    }
    expect(unknown).toEqual([]);
  });

  it("las relacionadas apuntan a calculadoras existentes y no a sí mismas", () => {
    const slugs = new Set(REGISTERED_SLUGS);
    const problems: string[] = [];

    for (const calculator of ALL_CALCULATORS) {
      for (const related of calculator.related) {
        if (related === calculator.slug) {
          problems.push(`${calculator.slug}: se relaciona consigo misma`);
        } else if (!slugs.has(related)) {
          problems.push(`${calculator.slug}: relacionada inexistente "${related}"`);
        }
      }
    }

    expect(problems).toEqual([]);
  });

  it("cada motor declara un esquema que rechaza entradas vacías", () => {
    const problems: string[] = [];
    for (const calculator of ALL_CALCULATORS) {
      const result = calculator.schema.safeParse({});
      if (result.success) problems.push(`${calculator.slug}: acepta un formulario vacío`);
    }
    expect(problems).toEqual([]);
  });

  it("los ejemplos publicados traen resultado y entradas", () => {
    const problems: string[] = [];
    for (const calculator of ALL_CALCULATORS) {
      calculator.examples.forEach((example, index) => {
        if (!example.title?.trim()) problems.push(`${calculator.slug}[${index}]: sin título`);
        if (!example.result?.trim()) problems.push(`${calculator.slug}[${index}]: sin resultado`);
        if (Object.keys(example.inputs).length === 0)
          problems.push(`${calculator.slug}[${index}]: sin entradas`);
      });
    }
    expect(problems).toEqual([]);
  });

  it("las fuentes citan referencia normativa o etiqueta verificable", () => {
    const problems: string[] = [];
    for (const calculator of ALL_CALCULATORS) {
      for (const source of calculator.sources) {
        if (!source.label?.trim()) problems.push(`${calculator.slug}: fuente sin etiqueta`);
        const hasRef = Boolean(source.normativeRef?.trim());
        const hasUrl = Boolean(source.url?.trim());
        if (!hasRef && !hasUrl) {
          problems.push(`${calculator.slug}: fuente "${source.label}" sin referencia ni URL`);
        }
        if (hasUrl && !/^https?:\/\//.test(source.url ?? "")) {
          problems.push(`${calculator.slug}: URL inválida "${source.url}"`);
        }
      }
    }
    expect(problems).toEqual([]);
  });

  it("todas las categorías tienen al menos una calculadora", () => {
    for (const category of CALCULATOR_CATEGORIES) {
      const count = ALL_CALCULATORS.filter((item) => item.category === category.slug).length;
      expect(count, `categoría ${category.slug}`).toBeGreaterThan(0);
    }
  });
});
