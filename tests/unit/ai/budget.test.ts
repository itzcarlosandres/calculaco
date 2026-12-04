import { describe, expect, it, vi } from "vitest";

import {
  computeCostUsd,
  estimatePromptTokens,
  estimateRequestCostUsd,
  evaluateBudget,
  getBudgetStatus,
  getSpendSummary,
  parsePricing,
  readPricing,
  savePricing,
  startOfBogotaDay,
  startOfBogotaMonth,
  canRun,
  type AIPricing,
} from "@/lib/ai/budget";

/** Pruebas del cálculo de gasto y de la política de presupuesto. */

const PRICING: AIPricing = { inputPer1MUsd: 1.5, outputPer1MUsd: 6 };

function fakeBudgetDb(input: {
  dayCost?: string | null;
  monthCost?: string | null;
  setting?: unknown;
}) {
  const upserts: unknown[] = [];
  const deletes: unknown[] = [];
  let aggregateCalls = 0;

  return {
    upserts,
    deletes,
    siteSetting: {
      findUnique: vi.fn(async () =>
        input.setting === undefined ? null : { key: "ai.pricing", value: input.setting },
      ),
      upsert: vi.fn(async (args: unknown) => {
        upserts.push(args);
        return args;
      }),
      deleteMany: vi.fn(async (args: unknown) => {
        deletes.push(args);
        return { count: 1 };
      }),
    },
    aIUsage: {
      aggregate: vi.fn(async () => {
        const value =
          aggregateCalls === 0
            ? (input.dayCost ?? null)
            : (input.monthCost ?? input.dayCost ?? null);
        aggregateCalls += 1;
        return {
          _sum: {
            costUsd: value === null ? null : { toString: () => value },
          },
        };
      }),
    },
  };
}

describe("cortes de día y mes en Colombia", () => {
  it("calcula el inicio del día civil (UTC−5)", () => {
    expect(
      startOfBogotaDay(new Date("2026-12-04T03:30:00.000Z")).toISOString(),
    ).toBe("2026-12-03T05:00:00.000Z");
  });

  it("trata la medianoche de Bogotá como inicio del día", () => {
    expect(
      startOfBogotaDay(new Date("2026-12-04T05:00:00.000Z")).toISOString(),
    ).toBe("2026-12-04T05:00:00.000Z");
  });

  it("calcula el inicio del mes civil", () => {
    expect(
      startOfBogotaMonth(new Date("2026-12-15T12:00:00.000Z")).toISOString(),
    ).toBe("2026-12-01T05:00:00.000Z");
    expect(
      startOfBogotaMonth(new Date("2026-01-01T03:00:00.000Z")).toISOString(),
    ).toBe("2025-12-01T05:00:00.000Z");
  });
});

describe("computeCostUsd", () => {
  it("calcula el costo por millón de tokens", () => {
    expect(
      computeCostUsd(
        { promptTokens: 1_000_000, completionTokens: 1_000_000 },
        PRICING,
      ),
    ).toBe(7.5);
  });

  it("redondea a seis decimales", () => {
    expect(
      computeCostUsd({ promptTokens: 1, completionTokens: 1 }, PRICING),
    ).toBe(0.000008);
  });

  it("devuelve 0 sin tarifa configurada", () => {
    expect(
      computeCostUsd({ promptTokens: 5_000, completionTokens: 5_000 }, null),
    ).toBe(0);
  });
});

describe("estimación de costo", () => {
  it("estima tokens de entrada con ~4 caracteres por token", () => {
    expect(estimatePromptTokens(400)).toBe(100);
    expect(estimatePromptTokens(0)).toBe(1);
  });

  it("devuelve 0 si no hay tarifa", () => {
    expect(
      estimateRequestCostUsd(
        { promptChars: 4_000, maxCompletionTokens: 2_048 },
        null,
      ),
    ).toBe(0);
  });

  it("estima un costo positivo con tarifa", () => {
    const estimate = estimateRequestCostUsd(
      { promptChars: 4_000, maxCompletionTokens: 2_048 },
      PRICING,
    );
    expect(estimate).toBeGreaterThan(0);
  });
});

describe("evaluateBudget", () => {
  const base = {
    dailySpentUsd: 1,
    monthlySpentUsd: 5,
    dailyBudgetUsd: 10,
    monthlyBudgetUsd: 50,
    estimatedCostUsd: 1,
  };

  it("permite ejecutar dentro del presupuesto", () => {
    const decision = evaluateBudget(base);
    expect(decision.allowed).toBe(true);
    expect(decision.reason).toBeNull();
    expect(decision.dailyRemainingUsd).toBe(9);
    expect(decision.monthlyRemainingUsd).toBe(45);
  });

  it("bloquea cuando el costo estimado supera el presupuesto diario", () => {
    const decision = evaluateBudget({
      ...base,
      dailySpentUsd: 9.5,
      estimatedCostUsd: 1,
    });
    expect(decision.allowed).toBe(false);
    expect(decision.reason).toBe("daily");
    expect(decision.message).toContain("presupuesto diario");
  });

  it("bloquea por presupuesto mensual aunque el día tenga margen", () => {
    const decision = evaluateBudget({
      ...base,
      monthlySpentUsd: 49.9,
      estimatedCostUsd: 1,
    });
    expect(decision.allowed).toBe(false);
    expect(decision.reason).toBe("monthly");
    expect(decision.message).toContain("presupuesto mensual");
  });

  it("permite todo cuando no hay presupuestos configurados", () => {
    const decision = evaluateBudget({
      dailySpentUsd: 1_000,
      monthlySpentUsd: 9_000,
      dailyBudgetUsd: null,
      monthlyBudgetUsd: null,
      estimatedCostUsd: 100,
    });
    expect(decision.allowed).toBe(true);
    expect(decision.dailyRemainingUsd).toBeNull();
    expect(decision.monthlyRemainingUsd).toBeNull();
  });
});

describe("lectura del gasto desde AIUsage", () => {
  it("suma el costo del día y del mes", async () => {
    const db = fakeBudgetDb({ dayCost: "1.25", monthCost: "8.5" });
    const summary = await getSpendSummary({
      db: db as never,
      now: new Date("2026-12-04T12:00:00.000Z"),
    });

    expect(summary.daySpentUsd).toBe(1.25);
    expect(summary.monthSpentUsd).toBe(8.5);
    expect(summary.dayStart.toISOString()).toBe("2026-12-04T05:00:00.000Z");
    expect(summary.monthStart.toISOString()).toBe("2026-12-01T05:00:00.000Z");
  });

  it("canRun bloquea con el gasto real aunque la estimación sea 0", async () => {
    const db = fakeBudgetDb({ dayCost: "12" });
    const decision = await canRun(0, {
      db: db as never,
      dailyBudgetUsd: 10,
      monthlyBudgetUsd: null,
      now: new Date("2026-12-04T12:00:00.000Z"),
    });

    expect(decision.allowed).toBe(false);
    expect(decision.reason).toBe("daily");
  });

  it("getBudgetStatus expone los cortes usados en el cálculo", async () => {
    const db = fakeBudgetDb({ dayCost: "0", monthCost: "0" });
    const status = await getBudgetStatus({
      db: db as never,
      dailyBudgetUsd: 5,
      monthlyBudgetUsd: 20,
      now: new Date("2026-12-04T12:00:00.000Z"),
    });

    expect(status.dayStart).toBe("2026-12-04T05:00:00.000Z");
    expect(status.monthStart).toBe("2026-12-01T05:00:00.000Z");
    expect(status.allowed).toBe(true);
  });
});

describe("tarifa de referencia (SiteSetting)", () => {
  it("valida la forma de la tarifa", () => {
    expect(
      parsePricing({ inputPer1MUsd: 1, outputPer1MUsd: 2 }),
    ).toEqual({ inputPer1MUsd: 1, outputPer1MUsd: 2 });
    expect(parsePricing({ inputPer1MUsd: -1, outputPer1MUsd: 2 })).toBeNull();
    expect(parsePricing({})).toBeNull();
    expect(parsePricing(null)).toBeNull();
  });

  it("lee la tarifa guardada y devuelve null si no es válida", async () => {
    const valid = fakeBudgetDb({
      setting: { inputPer1MUsd: 1, outputPer1MUsd: 2 },
    });
    await expect(readPricing(valid as never)).resolves.toEqual({
      inputPer1MUsd: 1,
      outputPer1MUsd: 2,
    });

    const invalid = fakeBudgetDb({ setting: { inputPer1MUsd: "x" } });
    await expect(readPricing(invalid as never)).resolves.toBeNull();
  });

  it("guarda y elimina la tarifa en SiteSetting", async () => {
    const db = fakeBudgetDb({});
    await savePricing({ inputPer1MUsd: 1.25, outputPer1MUsd: 2.5 }, db as never);
    expect(db.upserts).toHaveLength(1);

    await savePricing(null, db as never);
    expect(db.deletes).toHaveLength(1);
  });
});
