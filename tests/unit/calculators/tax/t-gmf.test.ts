import { describe, expect, it } from "vitest";

import { gmfCalculator } from "@/calculators/tax/gmf";

import {
  buildContext,
  gmfContext,
  metricValue,
  rowValue,
} from "./t-fixtures";

describe("calculadora GMF (4 × 1000)", () => {
  it("calcula el gravamen de una operación gravada con la tarifa del parámetro", () => {
    const input = gmfCalculator.schema.parse({
      valor: "1000000",
      tipoOperacion: "gravada",
    });
    const result = gmfCalculator.calculate(input, gmfContext());

    expect(result.blocked).toBeUndefined();
    expect(metricValue(result, "Gravamen GMF (4 × 1000)")).toBe(4_000);
    expect(metricValue(result, "Valor neto de la operación")).toBe(996_000);
    expect(rowValue(result, "Gravamen GMF")).toBe(4_000);
    expect(rowValue(result, "Valor de la operación")).toBe(1_000_000);
  });

  it("aproxima el gravamen al peso con HALF_UP (incluido el .5)", () => {
    // 123.457 × 0,4 % = 493,828 → 494; 125 × 0,4 % = 0,5 → 1.
    const casoFraccion = gmfCalculator.calculate(
      gmfCalculator.schema.parse({ valor: 123_457, tipoOperacion: "gravada" }),
      gmfContext(),
    );
    const casoMitad = gmfCalculator.calculate(
      gmfCalculator.schema.parse({ valor: 125, tipoOperacion: "gravada" }),
      gmfContext(),
    );

    expect(metricValue(casoFraccion, "Gravamen GMF (4 × 1000)")).toBe(494);
    expect(metricValue(casoFraccion, "Valor neto de la operación")).toBe(122_963);
    expect(metricValue(casoMitad, "Gravamen GMF (4 × 1000)")).toBe(1);
    expect(metricValue(casoMitad, "Valor neto de la operación")).toBe(124);
  });

  it("no causa GMF en una cuenta de ahorros marcada como exenta", () => {
    const result = gmfCalculator.calculate(
      gmfCalculator.schema.parse({
        valor: 2_000_000,
        tipoOperacion: "exenta-ahorros",
      }),
      gmfContext(),
    );

    expect(result.blocked).toBeUndefined();
    expect(metricValue(result, "Gravamen GMF (4 × 1000)")).toBe(0);
    expect(metricValue(result, "Valor neto de la operación")).toBe(2_000_000);
    expect(rowValue(result, "Tipo de operación")).toBe(
      "Exenta: cuenta de ahorros",
    );
    expect(result.notes.join(" ")).toContain("no se causa GMF");
    expect(result.warnings).toHaveLength(0);
  });

  it("no causa GMF en una cuenta de nómina marcada como exenta", () => {
    const result = gmfCalculator.calculate(
      gmfCalculator.schema.parse({
        valor: 3_500_000,
        tipoOperacion: "exenta-nomina",
      }),
      gmfContext(),
    );

    expect(metricValue(result, "Gravamen GMF (4 × 1000)")).toBe(0);
    expect(metricValue(result, "Valor neto de la operación")).toBe(3_500_000);
    expect(rowValue(result, "Tipo de operación")).toBe(
      "Exenta: cuenta de nómina",
    );
  });

  it("documenta que el GMF solo es deducible al 50 % y no lo recalcula", () => {
    const result = gmfCalculator.calculate(
      gmfCalculator.schema.parse({ valor: 1_000_000, tipoOperacion: "gravada" }),
      gmfContext(),
    );
    const notas = result.notes.join(" ");

    expect(notas).toContain("50 %");
    expect(notas).toContain("art. 115 E.T.");
    expect(result.warnings.some((warning) => warning.message.includes("50 %"))).toBe(
      true,
    );
  });

  it("bloquea el cálculo cuando la tarifa del GMF está pendiente de revisión", () => {
    const result = gmfCalculator.calculate(
      gmfCalculator.schema.parse({ valor: 1_000_000, tipoOperacion: "gravada" }),
      gmfContext({ value: null, status: "PENDING_REVIEW" }),
    );

    expect(result.blocked).toBeDefined();
    expect(result.blocked?.missingParams).toEqual(["gmf"]);
    expect(result.blocked?.reason).toContain("pendiente de verificación");
    expect(result.headline).toHaveLength(0);
  });

  it("bloquea el cálculo cuando no existe tarifa del GMF para el periodo", () => {
    const result = gmfCalculator.calculate(
      gmfCalculator.schema.parse({ valor: 1_000_000, tipoOperacion: "gravada" }),
      buildContext({}),
    );

    expect(result.blocked).toBeDefined();
    expect(result.blocked?.missingParams).toEqual(["gmf"]);
    expect(result.blocked?.reason).toContain("No se encontró");
  });

  it("acepta una tarifa verificada de 0 % sin producir NaN ni Infinity", () => {
    const result = gmfCalculator.calculate(
      gmfCalculator.schema.parse({ valor: 1_000_000, tipoOperacion: "gravada" }),
      gmfContext({ value: 0 }),
    );

    expect(result.blocked).toBeUndefined();
    expect(metricValue(result, "Gravamen GMF (4 × 1000)")).toBe(0);
    for (const metric of result.headline) {
      expect(typeof metric.value === "number" && Number.isFinite(metric.value)).toBe(
        true,
      );
    }
  });

  it("rechaza montos negativos desde el schema", () => {
    expect(() =>
      gmfCalculator.schema.parse({ valor: -1, tipoOperacion: "gravada" }),
    ).toThrow();
  });

  it("expone la metadata editorial y normativa requerida", () => {
    expect(gmfCalculator.slug).toBe("gmf-4x1000");
    expect(gmfCalculator.engineKey).toBe("gmf");
    expect(gmfCalculator.category).toBe("tributaria");
    expect(gmfCalculator.params).toEqual([
      { key: "gmf", label: "Tarifa del GMF", required: true },
    ]);
    expect(gmfCalculator.lastReviewedAt).toBe("2026-12-03");
    expect(gmfCalculator.faqs.length).toBeGreaterThanOrEqual(4);
    expect(gmfCalculator.examples.length).toBeGreaterThanOrEqual(2);
    expect(gmfCalculator.sources.length).toBeGreaterThanOrEqual(2);
    expect(gmfCalculator.related).toContain("uvt-a-pesos");
  });
});
