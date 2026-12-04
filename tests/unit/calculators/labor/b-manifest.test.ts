import { describe, expect, it } from "vitest";

import { laborCalculatorsB } from "@/calculators/labor/manifest-b";
import type { CalcContext } from "@/calculators/types";

import { emptyContext } from "./b-fixtures";

/**
 * Pruebas de integridad del manifest del grupo B.
 *
 * Verifican el registro de los siete motores, la unicidad de slugs y engineKeys,
 * la completitud editorial que exige el contrato de calculadoras y el bloqueo
 * correcto cuando el snapshot de parámetros legales está vacío.
 */

const EXPECTED_SLUGS = [
  "salario-neto",
  "salario-integral",
  "seguridad-social",
  "incapacidades",
  "indemnizacion-por-despido",
  "valor-hora-laboral",
  "aportes-independientes",
];

const EXPECTED_ENGINE_KEYS = [
  "net-salary",
  "integral-salary",
  "social-security",
  "disability-leave",
  "dismissal-severance",
  "hourly-rate",
  "independent-contributions",
];

const SAMPLE_INPUTS: Record<string, unknown> = {
  "salario-neto": {
    salarioBruto: 2_000_000,
    otrasDeducciones: 0,
    retencionFuente: 0,
    topeIbcSmmlv: 25,
  },
  "salario-integral": { salarioOrdinario: 30_000_000, minimoSmmlv: 10 },
  "seguridad-social": {
    salarioBase: 3_000_000,
    claseRiesgo: "1",
    empleadorExonerado: false,
    umbralExoneracionSmmlv: 10,
    topeIbcSmmlv: 25,
  },
  incapacidades: {
    salarioMensual: 3_000_000,
    diasIncapacidad: 10,
    tipo: "enfermedad-general",
  },
  "indemnizacion-por-despido": {
    tipoContrato: "indefinido",
    salarioMensual: 3_000_000,
    fechaIngreso: "2022-06-01",
    fechaTerminacion: "2025-12-01",
  },
  "valor-hora-laboral": { salarioMensual: 3_000_000 },
  "aportes-independientes": {
    ingresoMensual: 5_000_000,
    claseRiesgo: "1",
    porcentajeIbc: 40,
    topeIbcSmmlv: 25,
  },
};

function runWithContextEmpty(calculator: (typeof laborCalculatorsB)[number]) {
  const parsed = calculator.schema.parse(SAMPLE_INPUTS[calculator.slug]);
  return calculator.calculate(parsed, emptyContext());
}

describe("Manifest de calculadoras laborales (grupo B)", () => {
  it("registra exactamente los siete motores del grupo", () => {
    expect(laborCalculatorsB.map((calculator) => calculator.slug)).toEqual(EXPECTED_SLUGS);
    expect(laborCalculatorsB.map((calculator) => calculator.engineKey)).toEqual(
      EXPECTED_ENGINE_KEYS,
    );
  });

  it("mantiene slugs y engineKeys únicos", () => {
    const slugs = laborCalculatorsB.map((calculator) => calculator.slug);
    const engineKeys = laborCalculatorsB.map((calculator) => calculator.engineKey);

    expect(new Set(slugs).size).toBe(slugs.length);
    expect(new Set(engineKeys).size).toBe(engineKeys.length);
  });

  it("completa el contenido editorial exigido por el contrato", () => {
    for (const calculator of laborCalculatorsB) {
      expect(calculator.category).toBe("laboral");
      expect(calculator.name.length).toBeGreaterThan(5);
      expect(calculator.shortDescription.length).toBeGreaterThan(20);
      expect(calculator.intro.length).toBeGreaterThan(80);
      expect(calculator.heading?.length ?? 0).toBeGreaterThan(10);
      expect(calculator.icon.length).toBeGreaterThan(2);
      expect(calculator.fields.length).toBeGreaterThan(0);
      expect(calculator.formulas.length).toBeGreaterThanOrEqual(3);
      expect(calculator.examples.length).toBeGreaterThanOrEqual(3);
      expect(calculator.faqs.length).toBeGreaterThanOrEqual(4);
      expect(calculator.sources.length).toBeGreaterThanOrEqual(2);
      expect(calculator.related.length).toBeGreaterThan(0);
      expect(calculator.lastReviewedAt).toBe("2026-12-03");
    }
  });

  it("declara los parámetros legales obligatorios de cada motor", () => {
    const requiredKeys = (slug: string): string[] =>
      laborCalculatorsB
        .find((calculator) => calculator.slug === slug)!
        .params.filter((param) => param.required !== false)
        .map((param) => param.key);

    expect(requiredKeys("salario-neto")).toEqual(
      expect.arrayContaining(["smmlv", "salud-empleado", "pension-empleado"]),
    );
    expect(requiredKeys("salario-integral")).toEqual(
      expect.arrayContaining(["salario-integral-recargo", "smmlv"]),
    );
    expect(requiredKeys("seguridad-social")).toEqual(
      expect.arrayContaining([
        "smmlv",
        "salud-empleador",
        "pension-empleador",
        "caja-compensacion",
        "sena",
        "icbf",
      ]),
    );
    expect(requiredKeys("valor-hora-laboral")).toEqual(
      expect.arrayContaining(["jornada-semanal-horas", "recargo-nocturno"]),
    );
    expect(requiredKeys("indemnizacion-por-despido")).toContain("smmlv");
    expect(requiredKeys("aportes-independientes")).toEqual(
      expect.arrayContaining(["smmlv", "salud-empleado", "pension-empleador"]),
    );
  });

  it("bloquea los motores que dependen de parámetros con un snapshot vacío", () => {
    for (const calculator of laborCalculatorsB) {
      if (calculator.slug === "incapacidades") continue;
      const result = runWithContextEmpty(calculator);
      expect(result.blocked, `${calculator.slug} debía bloquearse`).toBeDefined();
      expect(result.headline).toHaveLength(0);
    }
  });

  it("la incapacidad por accidente laboral no depende de parámetros legales", () => {
    const calculator = laborCalculatorsB.find(
      (item) => item.slug === "incapacidades",
    )!;
    const parsed = calculator.schema.parse({
      salarioMensual: 3_000_000,
      diasIncapacidad: 30,
      tipo: "accidente-laboral",
    });
    const context: CalcContext = emptyContext();
    const result = calculator.calculate(parsed, context);

    expect(result.blocked).toBeUndefined();
    expect(result.headline[0]?.value).toBe(3_000_000);
  });

  it("conserva una fecha de revisión humana común y vigente", () => {
    const reviewed = new Set(
      laborCalculatorsB.map((calculator) => calculator.lastReviewedAt),
    );

    expect([...reviewed]).toEqual(["2026-12-03"]);
  });
});
