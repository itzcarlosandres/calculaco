import { describe, expect, it } from "vitest";

import { saludYPensionCalculator } from "@/calculators/labor/salud-y-pension";
import { createParamResolver } from "@/calculators/shared/params";
import type { CalcContext } from "@/calculators/types";
import type {
  LegalParameterSnapshot,
  LegalParameterValue,
} from "@/types/legal-parameters";

/**
 * Pruebas de la calculadora de salud y pensión.
 *
 * Los parámetros usados son HIPÓTESIS DE PRUEBA (SMMLV 1.000.000 y porcentajes
 * legales conocidos) para verificar la aritmética; no representan valores
 * oficiales de ningún periodo.
 */

const AS_OF = "2026-12-05";

function makeContext(values: Record<string, number | null>): CalcContext {
  const snapshot: LegalParameterSnapshot = {
    asOf: AS_OF,
    periodLabel: "2026",
    missingKeys: [],
    values: Object.fromEntries(
      Object.entries(values).map(([key, value]) => [
        key,
        {
          key,
          label: key,
          unit: "PERCENT",
          status: value === null ? "PENDING_REVIEW" : "VERIFIED",
          value,
          textValue: null,
          validFrom: "2026-01-01",
          validTo: null,
          sourceName: "Fixture de prueba (no oficial)",
          sourceUrl: null,
          normativeRef: null,
          verifiedAt: AS_OF,
        } satisfies LegalParameterValue,
      ]),
    ),
  };
  const resolver = createParamResolver(snapshot);
  return { ...resolver, referenceDate: resolver.date, dryRun: true };
}

const BASE_VALUES = {
  smmlv: 1_000_000,
  "salud-empleado": 4,
  "salud-empleador": 8.5,
  "pension-empleado": 4,
  "pension-empleador": 12,
  "fsp-empleado": 1,
};

function run(values: Record<string, number | null>, input: Record<string, unknown>) {
  const parsed = saludYPensionCalculator.schema.parse(input);
  return saludYPensionCalculator.calculate(parsed, makeContext(values));
}

describe("calculadora de salud y pensión (fixtures hipotéticos)", () => {
  it("calcula descuentos del empleado y aportes del empleador", () => {
    const result = run(BASE_VALUES, {
      perfil: "empleado",
      ingresoMensual: 3_000_000,
    });

    expect(result.blocked).toBeUndefined();
    const empleado = result.headline.find((m) => m.label.includes("empleado"));
    expect(empleado?.value).toBe(240_000); // 4 % + 4 % = 8 % de 3.000.000

    const empleador = result.headline.find((m) => m.label.includes("empleador"));
    expect(empleador?.value).toBe(615_000); // 8,5 % + 12 % = 20,5 %

    const neto = result.headline.find((m) => m.label.includes("neto"));
    expect(neto?.value).toBe(2_760_000);

    const total = result.breakdown.find((row) => row.label.includes("Total al sistema"));
    expect(total?.value).toBe(855_000);
  });

  it("suma el Fondo de Solidaridad cuando el IBC llega a 4 SMMLV", () => {
    const result = run(BASE_VALUES, {
      perfil: "empleado",
      ingresoMensual: 10_000_000,
    });

    // 4 % salud + 4 % pensión + 1 % FSP = 9 %
    expect(result.headline.find((m) => m.label.includes("empleado"))?.value).toBe(900_000);
    expect(result.notes.join(" ")).toMatch(/Fondo de Solidaridad/);
  });

  it("aplica el tope de 25 SMMLV con advertencia", () => {
    const result = run(BASE_VALUES, {
      perfil: "empleado",
      ingresoMensual: 100_000_000,
    });

    const ibc = result.breakdown.find((row) => row.label.includes("Base de cotización"));
    expect(ibc?.value).toBe(25_000_000);
    expect(result.warnings.some((w) => /tope de 25 SMMLV/.test(w.message))).toBe(true);
  });

  it("calcula el aporte del independiente sobre el 40 % del ingreso", () => {
    const result = run(BASE_VALUES, {
      perfil: "independiente",
      ingresoMensual: 6_000_000,
    });

    const ibc = result.breakdown.find((row) => row.label.startsWith("IBC"));
    expect(ibc?.value).toBe(2_400_000);

    const total = result.headline[0]?.value;
    // 12,5 % salud + 16 % pensión = 28,5 % de 2.400.000 = 684.000
    expect(total).toBe(684_000);
  });

  it("respeta el mínimo de 1 SMMLV para independientes", () => {
    const result = run(BASE_VALUES, {
      perfil: "independiente",
      ingresoMensual: 1_000_000,
    });

    const ibc = result.breakdown.find((row) => row.label.startsWith("IBC"));
    expect(ibc?.value).toBe(1_000_000); // 40 % = 400.000 → se ajusta a 1 SMMLV
    expect(result.notes.join(" ")).toMatch(/mínimo legal/);
  });

  it("se bloquea si falta un parámetro obligatorio", () => {
    const result = run(
      { ...BASE_VALUES, smmlv: null },
      { perfil: "empleado", ingresoMensual: 3_000_000 },
    );

    expect(result.blocked).toBeDefined();
    expect(result.blocked?.missingParams).toContain("smmlv");
    expect(result.headline).toHaveLength(0);
  });

  it("rechaza un formulario vacío", () => {
    expect(saludYPensionCalculator.schema.safeParse({}).success).toBe(false);
    expect(
      saludYPensionCalculator.schema.safeParse({ perfil: "empleado", ingresoMensual: 0 })
        .success,
    ).toBe(false);
  });
});
