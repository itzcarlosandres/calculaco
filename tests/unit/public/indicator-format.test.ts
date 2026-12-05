import { describe, expect, it } from "vitest";

import { formatIndicatorValue } from "@/features/public/components/indicator-grid";
import type { PublicIndicator } from "@/repositories/content.repository";

function indicator(unit: string, value: string | null): PublicIndicator {
  return {
    id: "test",
    key: "test",
    name: "Indicador de prueba",
    unit,
    description: null,
    sourceName: "Fuente de prueba",
    sourceUrl: null,
    latestValue: value
      ? {
          value,
          periodLabel: "Periodo de prueba",
          validFrom: new Date("2026-12-05T00:00:00.000Z"),
          sourceUrl: null,
        }
      : null,
  };
}

describe("formato de indicadores económicos", () => {
  it("muestra la TRM con dos decimales", () => {
    const formatted = formatIndicatorValue(indicator("COP por USD", "3523.12"));
    expect(formatted?.replace(/\s/g, " ")).toBe("$ 3.523,12");
  });

  it("muestra los porcentajes con dos decimales", () => {
    expect(formatIndicatorValue(indicator("%", "6.2994"))).toBe("6,30 %");
    expect(formatIndicatorValue(indicator("%", "0.2"))).toBe("0,20 %");
  });

  it("muestra los valores en pesos sin decimales", () => {
    const formatted = formatIndicatorValue(indicator("COP", "52374"));
    expect(formatted?.replace(/\s/g, " ")).toBe("$ 52.374");
  });

  it("devuelve null cuando no hay valor verificado", () => {
    expect(formatIndicatorValue(indicator("COP", null))).toBeNull();
    expect(formatIndicatorValue(indicator("%", null))).toBeNull();
  });

  it("no produce NaN", () => {
    const formatted = formatIndicatorValue(indicator("COP", "no-es-numero"));
    expect(formatted).not.toMatch(/NaN/);
  });
});
