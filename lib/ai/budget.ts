import type { PrismaClient } from "@prisma/client";
import { z } from "zod";

import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";

import type { AIUsageMetrics } from "./provider";

/**
 * Presupuesto de IA.
 *
 * El gasto se calcula **sumando `AIUsage.costUsd`** (valor ya registrado por el
 * worker). CalculaCO no inventa tarifas: si no hay una tarifa de referencia
 * configurada en `SiteSetting` (`ai.pricing`), el costo registrado es 0 y la UI
 * lo advierte. Los límites diario y mensual viven en `AIProvider`.
 *
 * Los cortes de día y mes son de Colombia (UTC−5, sin horario de verano).
 */

const BOGOTA_OFFSET_MS = -5 * 60 * 60 * 1000;
const USD_DECIMALS = 6;
const BUDGET_EPSILON = 1e-9;

export const AI_PRICING_SETTING_KEY = "ai.pricing";
export const AI_PRICING_SETTING_DESCRIPTION =
  "Tarifas de referencia de IA en USD por millón de tokens (entrada/salida). Vacío = costo 0: no se inventan precios.";

const pricingSchema = z.object({
  inputPer1MUsd: z.number().finite().min(0).max(100_000),
  outputPer1MUsd: z.number().finite().min(0).max(100_000),
});

export type AIPricing = z.infer<typeof pricingSchema>;

/** Cliente mínimo necesario (facilita dobles en pruebas). */
export type AiBudgetDb = Pick<PrismaClient, "aIUsage" | "siteSetting">;

export type AISpendSummary = {
  daySpentUsd: number;
  monthSpentUsd: number;
  dayStart: Date;
  monthStart: Date;
};

export type BudgetDecision = {
  allowed: boolean;
  reason: "daily" | "monthly" | null;
  message: string;
  estimatedCostUsd: number;
  dailySpentUsd: number;
  monthlySpentUsd: number;
  dailyBudgetUsd: number | null;
  monthlyBudgetUsd: number | null;
  dailyRemainingUsd: number | null;
  monthlyRemainingUsd: number | null;
};

function decimalToNumber(
  value: number | string | { toString(): string } | null | undefined,
): number {
  if (value === null || value === undefined) return 0;
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  const parsed = Number(value.toString());
  return Number.isFinite(parsed) ? parsed : 0;
}

function roundUsd(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 10 ** USD_DECIMALS) / 10 ** USD_DECIMALS;
}

/** Inicio del día civil colombiano que contiene `reference`, como instante UTC. */
export function startOfBogotaDay(reference: Date = new Date()): Date {
  const shifted = new Date(reference.getTime() + BOGOTA_OFFSET_MS);
  const utcMidnight = Date.UTC(
    shifted.getUTCFullYear(),
    shifted.getUTCMonth(),
    shifted.getUTCDate(),
  );
  return new Date(utcMidnight - BOGOTA_OFFSET_MS);
}

/** Inicio del mes civil colombiano que contiene `reference`, como instante UTC. */
export function startOfBogotaMonth(reference: Date = new Date()): Date {
  const shifted = new Date(reference.getTime() + BOGOTA_OFFSET_MS);
  const utcFirstDay = Date.UTC(
    shifted.getUTCFullYear(),
    shifted.getUTCMonth(),
    1,
  );
  return new Date(utcFirstDay - BOGOTA_OFFSET_MS);
}

export function parsePricing(value: unknown): AIPricing | null {
  const parsed = pricingSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/** Tarifa de referencia configurada, o `null` si no existe/no es válida. */
export async function readPricing(
  db: AiBudgetDb = prisma,
): Promise<AIPricing | null> {
  try {
    const row = await db.siteSetting.findUnique({
      where: { key: AI_PRICING_SETTING_KEY },
    });
    if (!row) return null;
    return parsePricing(row.value);
  } catch (error) {
    logger.warn("No se pudo leer la tarifa de referencia de IA", {
      error: error instanceof Error ? error.message : String(error),
    });
    return null;
  }
}

export async function savePricing(
  pricing: AIPricing | null,
  db: AiBudgetDb = prisma,
): Promise<void> {
  if (!pricing) {
    await db.siteSetting.deleteMany({ where: { key: AI_PRICING_SETTING_KEY } });
    return;
  }

  const value: AIPricing = {
    inputPer1MUsd: roundUsd(Math.max(0, pricing.inputPer1MUsd)),
    outputPer1MUsd: roundUsd(Math.max(0, pricing.outputPer1MUsd)),
  };

  await db.siteSetting.upsert({
    where: { key: AI_PRICING_SETTING_KEY },
    create: {
      key: AI_PRICING_SETTING_KEY,
      value,
      description: AI_PRICING_SETTING_DESCRIPTION,
    },
    update: { value, description: AI_PRICING_SETTING_DESCRIPTION },
  });
}

/**
 * Costo en USD de una llamada. Sin tarifa configurada devuelve 0 (nunca una
 * cifra inventada).
 */
export function computeCostUsd(
  usage: Pick<AIUsageMetrics, "promptTokens" | "completionTokens">,
  pricing: AIPricing | null | undefined,
): number {
  if (!pricing) return 0;
  const promptTokens = Math.max(0, usage.promptTokens);
  const completionTokens = Math.max(0, usage.completionTokens);
  const cost =
    (promptTokens / 1_000_000) * pricing.inputPer1MUsd +
    (completionTokens / 1_000_000) * pricing.outputPer1MUsd;
  return roundUsd(cost);
}

/** Estimación gruesa de tokens de entrada (≈4 caracteres por token). */
export function estimatePromptTokens(promptChars: number): number {
  return Math.max(1, Math.ceil(Math.max(0, promptChars) / 4));
}

/** Costo estimado antes de llamar al proveedor (para el control de presupuesto). */
export function estimateRequestCostUsd(
  input: { promptChars: number; maxCompletionTokens: number },
  pricing: AIPricing | null | undefined,
): number {
  if (!pricing) return 0;
  return computeCostUsd(
    {
      promptTokens: estimatePromptTokens(input.promptChars),
      completionTokens: Math.max(0, input.maxCompletionTokens),
    },
    pricing,
  );
}

/** Gasto acumulado del día y del mes civiles de Colombia. */
export async function getSpendSummary(options: {
  db?: AiBudgetDb;
  now?: Date;
} = {}): Promise<AISpendSummary> {
  const db = options.db ?? prisma;
  const now = options.now ?? new Date();
  const dayStart = startOfBogotaDay(now);
  const monthStart = startOfBogotaMonth(now);

  const [day, month] = await Promise.all([
    db.aIUsage.aggregate({
      _sum: { costUsd: true },
      where: { createdAt: { gte: dayStart } },
    }),
    db.aIUsage.aggregate({
      _sum: { costUsd: true },
      where: { createdAt: { gte: monthStart } },
    }),
  ]);

  return {
    daySpentUsd: roundUsd(decimalToNumber(day._sum.costUsd)),
    monthSpentUsd: roundUsd(decimalToNumber(month._sum.costUsd)),
    dayStart,
    monthStart,
  };
}

/**
 * Decide si un gasto estimado cabe en los presupuestos configurados.
 * Función pura: no toca la base de datos.
 */
export function evaluateBudget(input: {
  dailySpentUsd: number;
  monthlySpentUsd: number;
  dailyBudgetUsd: number | null;
  monthlyBudgetUsd: number | null;
  estimatedCostUsd?: number;
}): BudgetDecision {
  const estimated = roundUsd(Math.max(0, input.estimatedCostUsd ?? 0));
  const dailySpent = roundUsd(Math.max(0, input.dailySpentUsd));
  const monthlySpent = roundUsd(Math.max(0, input.monthlySpentUsd));

  const dailyRemaining =
    input.dailyBudgetUsd === null
      ? null
      : roundUsd(Math.max(0, input.dailyBudgetUsd - dailySpent));
  const monthlyRemaining =
    input.monthlyBudgetUsd === null
      ? null
      : roundUsd(Math.max(0, input.monthlyBudgetUsd - monthlySpent));

  const dailyExceeded =
    input.dailyBudgetUsd !== null &&
    dailySpent + estimated > input.dailyBudgetUsd + BUDGET_EPSILON;
  const monthlyExceeded =
    input.monthlyBudgetUsd !== null &&
    monthlySpent + estimated > input.monthlyBudgetUsd + BUDGET_EPSILON;

  const reason = dailyExceeded ? "daily" : monthlyExceeded ? "monthly" : null;

  let message = "Dentro del presupuesto de IA.";
  if (reason === "daily") {
    message = `Se alcanzó el presupuesto diario de IA (USD ${dailySpent.toFixed(4)} de ${input.dailyBudgetUsd?.toFixed(2)}).`;
  } else if (reason === "monthly") {
    message = `Se alcanzó el presupuesto mensual de IA (USD ${monthlySpent.toFixed(4)} de ${input.monthlyBudgetUsd?.toFixed(2)}).`;
  }

  return {
    allowed: reason === null,
    reason,
    message,
    estimatedCostUsd: estimated,
    dailySpentUsd: dailySpent,
    monthlySpentUsd: monthlySpent,
    dailyBudgetUsd: input.dailyBudgetUsd,
    monthlyBudgetUsd: input.monthlyBudgetUsd,
    dailyRemainingUsd: dailyRemaining,
    monthlyRemainingUsd: monthlyRemaining,
  };
}

/**
 * ¿Se puede ejecutar una generación con este costo estimado?
 *
 * `estimatedCostUsd` puede ser 0 cuando no hay tarifa configurada; en ese caso
 * solo se bloquea si el gasto real ya alcanzó el límite.
 */
export async function canRun(
  estimatedCostUsd: number,
  options: {
    db?: AiBudgetDb;
    now?: Date;
    dailyBudgetUsd: number | null;
    monthlyBudgetUsd: number | null;
  },
): Promise<BudgetDecision> {
  const summary = await getSpendSummary({ db: options.db, now: options.now });
  return evaluateBudget({
    dailySpentUsd: summary.daySpentUsd,
    monthlySpentUsd: summary.monthSpentUsd,
    dailyBudgetUsd: options.dailyBudgetUsd,
    monthlyBudgetUsd: options.monthlyBudgetUsd,
    estimatedCostUsd,
  });
}

/** Estado del presupuesto para el panel (gasto actual y margen). */
export async function getBudgetStatus(options: {
  db?: AiBudgetDb;
  now?: Date;
  dailyBudgetUsd: number | null;
  monthlyBudgetUsd: number | null;
}): Promise<BudgetDecision & { dayStart: string; monthStart: string }> {
  const summary = await getSpendSummary({ db: options.db, now: options.now });
  const decision = evaluateBudget({
    dailySpentUsd: summary.daySpentUsd,
    monthlySpentUsd: summary.monthSpentUsd,
    dailyBudgetUsd: options.dailyBudgetUsd,
    monthlyBudgetUsd: options.monthlyBudgetUsd,
    estimatedCostUsd: 0,
  });

  return {
    ...decision,
    dayStart: summary.dayStart.toISOString(),
    monthStart: summary.monthStart.toISOString(),
  };
}
