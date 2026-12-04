import { describe, expect, it } from "vitest";

import { pesosAUvtCalculator } from "@/calculators/tax/pesos-a-uvt";
import { uvtAPesosCalculator } from "@/calculators/tax/uvt-a-pesos";

import {
  buildContext,
  metricValue,
  rowValue,
  uvtContext,
  UVT_HIPOTESIS_COP,
} from "./t-fixtures";

describe("conversor de UVT a pesos", () => {
  it("convierte UVT a pesos con el valor del parámetro", () => {
    const input = uvtAPesosCalculator.schema.parse({ cantidadUvt: "10" });
    const result = uvtAPesosCalculator.calculate(input, uvtContext());

    expect(result.blocked).toBeUndefined();
    expect(metricValue(result, "Equivalente en pesos")).toBe(500_000);
    expect(metricValue(result, "Valor de la UVT aplicado")).toBe(
      UVT_HIPOTESIS_COP,
    );
    expect(rowValue(result, "Cantidad de UVT")).toBe(10);
  });

  it("convierte cantidades fraccionarias de UVT", () => {
    const result = uvtAPesosCalculator.calculate(
      uvtAPesosCalculator.schema.parse({ cantidadUvt: 1.5 }),
      uvtContext(),
    );

    expect(metricValue(result, "Equivalente en pesos")).toBe(75_000);
  });

  it("redondea al peso con HALF_UP el resultado en pesos", () => {
    // 0,12345 × 50.000 = 6.172,5 → 6.173
    const result = uvtAPesosCalculator.calculate(
      uvtAPesosCalculator.schema.parse({ cantidadUvt: 0.12345 }),
      uvtContext(),
    );

    expect(metricValue(result, "Equivalente en pesos")).toBe(6_173);
  });

  it("bloquea cuando el parámetro uvt está pendiente de revisión", () => {
    const result = uvtAPesosCalculator.calculate(
      uvtAPesosCalculator.schema.parse({ cantidadUvt: 10 }),
      uvtContext({ value: null, status: "PENDING_REVIEW" }),
    );

    expect(result.blocked).toBeDefined();
    expect(result.blocked?.missingParams).toEqual(["uvt"]);
    expect(result.blocked?.reason).toContain("pendiente de verificación");
    expect(result.headline).toHaveLength(0);
  });

  it("bloquea cuando no existe valor de UVT para el periodo", () => {
    const result = uvtAPesosCalculator.calculate(
      uvtAPesosCalculator.schema.parse({ cantidadUvt: 10 }),
      buildContext({}),
    );

    expect(result.blocked?.missingParams).toEqual(["uvt"]);
    expect(result.blocked?.reason).toContain("No se encontró");
  });

  it("expone vigencia y fuente del parámetro en las notas", () => {
    const result = uvtAPesosCalculator.calculate(
      uvtAPesosCalculator.schema.parse({ cantidadUvt: 10 }),
      uvtContext(),
    );
    const notas = result.notes.join(" ");

    expect(notas).toContain("Vigencia del parámetro: desde 2026-01-01");
    expect(notas).toContain("https://www.dian.gov.co");
    expect(notas).toContain("Referencia normativa");
  });
});

describe("conversor de pesos a UVT", () => {
  it("convierte pesos a UVT con el valor del parámetro", () => {
    const input = pesosAUvtCalculator.schema.parse({ pesos: "500000" });
    const result = pesosAUvtCalculator.calculate(input, uvtContext());

    expect(result.blocked).toBeUndefined();
    expect(metricValue(result, "Equivalente en UVT")).toBe(10);
    expect(metricValue(result, "Valor de la UVT aplicado")).toBe(
      UVT_HIPOTESIS_COP,
    );
  });

  it("expresa el resultado con 4 decimales", () => {
    const result = pesosAUvtCalculator.calculate(
      pesosAUvtCalculator.schema.parse({ pesos: 25_005 }),
      uvtContext(),
    );

    // 25.005 ÷ 50.000 = 0,5001
    expect(metricValue(result, "Equivalente en UVT")).toBe(0.5001);
  });

  it("redondea el equivalente en UVT a 4 decimales con HALF_UP", () => {
    const result = pesosAUvtCalculator.calculate(
      pesosAUvtCalculator.schema.parse({ pesos: 33_333 }),
      uvtContext(),
    );

    // 33.333 ÷ 50.000 = 0,66666 → 0,6667
    expect(metricValue(result, "Equivalente en UVT")).toBe(0.6667);
  });

  it("bloquea cuando el parámetro uvt está pendiente de revisión", () => {
    const result = pesosAUvtCalculator.calculate(
      pesosAUvtCalculator.schema.parse({ pesos: 500_000 }),
      uvtContext({ value: null, status: "PENDING_REVIEW" }),
    );

    expect(result.blocked?.missingParams).toEqual(["uvt"]);
    expect(result.blocked?.reason).toContain("pendiente de verificación");
  });

  it("bloquea cuando no existe valor de UVT para el periodo", () => {
    const result = pesosAUvtCalculator.calculate(
      pesosAUvtCalculator.schema.parse({ pesos: 500_000 }),
      buildContext({}),
    );

    expect(result.blocked?.missingParams).toEqual(["uvt"]);
    expect(result.blocked?.reason).toContain("No se encontró");
  });
});

describe("conversión UVT ↔ pesos (ida y vuelta)", () => {
  it("conserva el valor al convertir UVT → pesos → UVT", () => {
    const ida = uvtAPesosCalculator.calculate(
      uvtAPesosCalculator.schema.parse({ cantidadUvt: 1.2345 }),
      uvtContext(),
    );
    const pesos = metricValue(ida, "Equivalente en pesos");

    expect(pesos).toBe(61_725);

    const vuelta = pesosAUvtCalculator.calculate(
      pesosAUvtCalculator.schema.parse({ pesos }),
      uvtContext(),
    );

    expect(metricValue(vuelta, "Equivalente en UVT")).toBe(1.2345);
  });

  it("conserva el valor al convertir pesos → UVT → pesos", () => {
    const ida = pesosAUvtCalculator.calculate(
      pesosAUvtCalculator.schema.parse({ pesos: 750_000 }),
      uvtContext(),
    );
    const uvt = metricValue(ida, "Equivalente en UVT");

    expect(uvt).toBe(15);

    const vuelta = uvtAPesosCalculator.calculate(
      uvtAPesosCalculator.schema.parse({ cantidadUvt: uvt }),
      uvtContext(),
    );

    expect(metricValue(vuelta, "Equivalente en pesos")).toBe(750_000);
  });
});

describe("metadata de los conversores de UVT", () => {
  it("registra los engineKey y slugs esperados", () => {
    expect(uvtAPesosCalculator.slug).toBe("uvt-a-pesos");
    expect(uvtAPesosCalculator.engineKey).toBe("uvt-to-cop");
    expect(pesosAUvtCalculator.slug).toBe("pesos-a-uvt");
    expect(pesosAUvtCalculator.engineKey).toBe("cop-to-uvt");

    for (const calculator of [uvtAPesosCalculator, pesosAUvtCalculator]) {
      expect(calculator.category).toBe("tributaria");
      expect(calculator.params).toEqual([
        { key: "uvt", label: "Valor de la UVT en pesos", required: true },
      ]);
      expect(calculator.lastReviewedAt).toBe("2026-12-03");
      expect(calculator.faqs.length).toBeGreaterThanOrEqual(4);
      expect(calculator.sources.length).toBeGreaterThanOrEqual(2);
    }
  });
});
