import { describe, expect, it } from "vitest";

import { retencionCalculator } from "@/calculators/tax/retencion";

import { buildContext } from "./t-fixtures";

describe("retención en la fuente (rentas de trabajo)", () => {
  it("devuelve un resultado bloqueado porque la tabla del art. 383 E.T. no está verificada", () => {
    const input = retencionCalculator.schema.parse({ pagosGravables: "5000000" });
    const result = retencionCalculator.calculate(input, buildContext({}));

    expect(result.blocked).toBeDefined();
    expect(result.blocked?.missingParams).toEqual(["retencion-tabla-383"]);
    expect(result.blocked?.reason).toContain("artículo 383 E.T.");
    expect(result.blocked?.reason).toContain("no está verificada");
    expect(result.headline).toHaveLength(0);
    expect(result.breakdown).toHaveLength(0);
  });

  it("mantiene el bloqueo aunque el parámetro uvt esté verificado", () => {
    const input = retencionCalculator.schema.parse({ pagosGravables: 5_000_000 });
    const result = retencionCalculator.calculate(
      input,
      buildContext({ uvt: { value: 50_000, unit: "COP" } }),
    );

    expect(result.blocked?.reason).toContain("no está verificada");
    expect(result.headline).toHaveLength(0);
  });

  it("declara el alcance y advierte que no cubre rentas de capital ni no residentes", () => {
    const result = retencionCalculator.calculate(
      retencionCalculator.schema.parse({ pagosGravables: 5_000_000 }),
      buildContext({}),
    );
    const notas = result.notes.join(" ");

    expect(notas).toContain("rentas de trabajo");
    expect(notas).toContain("No cubre rentas de capital");
    expect(notas).toContain("no residentes");
    expect(
      result.warnings.some((warning) => warning.severity === "danger"),
    ).toBe(true);
  });

  it("no devuelve cifras de retención en ningún caso", () => {
    for (const pagosGravables of [0, 1, 2_500_000, 50_000_000]) {
      const result = retencionCalculator.calculate(
        retencionCalculator.schema.parse({ pagosGravables }),
        buildContext({}),
      );

      expect(result.blocked).toBeDefined();
      expect(result.headline).toHaveLength(0);
      expect(result.summary).toBeUndefined();
    }
  });

  it("rechaza montos negativos desde el schema", () => {
    expect(() =>
      retencionCalculator.schema.parse({ pagosGravables: -100 }),
    ).toThrow();
  });

  it("expone la metadata editorial y normativa requerida", () => {
    expect(retencionCalculator.slug).toBe("retencion-en-la-fuente");
    expect(retencionCalculator.engineKey).toBe("withholding-tax");
    expect(retencionCalculator.category).toBe("tributaria");
    expect(retencionCalculator.params).toEqual([]);
    expect(retencionCalculator.lastReviewedAt).toBe("2026-12-03");
    expect(retencionCalculator.faqs.length).toBeGreaterThanOrEqual(4);
    expect(retencionCalculator.sources.length).toBeGreaterThanOrEqual(2);
    expect(retencionCalculator.sources.some((source) =>
      source.normativeRef?.includes("383"),
    )).toBe(true);
  });
});
