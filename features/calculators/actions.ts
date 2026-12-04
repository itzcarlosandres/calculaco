"use server";

import { randomUUID } from "node:crypto";

import { getCalculatorBySlug } from "@/calculators/registry";
import type { CalcResult } from "@/calculators/types";
import { executeCalculator, type ExecutedCalculator } from "@/features/calculators/execute";
import { todayBogotaISO } from "@/lib/dates";
import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import { RATE_LIMITS, rateLimit } from "@/lib/rate-limit";
import { getLegalParameterSnapshot } from "@/services/legal-parameters.service";

/**
 * Acción de servidor que ejecuta una calculadora.
 *
 * Motivos de esta decisión (docs/ARCHITECTURE.md, ADR-001):
 * - Los motores no viajan al cliente: menos JavaScript y una sola fuente de verdad.
 * - El snapshot de parámetros se resuelve en el servidor con la fecha de cálculo.
 * - El input se valida con Zod antes de ejecutar (nunca se confía en el navegador).
 * - No se registran los valores introducidos: solo el slug de la calculadora.
 */

export type CalculatorRunResult =
  | ExecutedCalculator
  | {
      ok: false;
      slug: string;
      error: "not-found" | "rate-limited" | "internal";
      message: string;
    };

function resolveCalculationDate(period: string): string {
  const today = todayBogotaISO();
  const currentYear = today.slice(0, 4);

  if (!/^\d{4}$/.test(period)) return today;
  if (period >= currentYear) return today;
  return `${period}-12-31`;
}

export async function runCalculatorAction(input: {
  slug: string;
  period?: string;
  values: Record<string, string>;
}): Promise<CalculatorRunResult> {
  const { slug } = input;

  const definition = getCalculatorBySlug(slug);
  if (!definition) {
    return {
      ok: false,
      slug,
      error: "not-found",
      message: "La calculadora solicitada no existe.",
    };
  }

  const limit = rateLimit(`calc:${slug}`, RATE_LIMITS.analytics);
  if (!limit.ok) {
    return {
      ok: false,
      slug,
      error: "rate-limited",
      message:
        "Demasiados cálculos en muy poco tiempo. Espera unos segundos e inténtalo de nuevo.",
    };
  }

  const asOf = resolveCalculationDate(input.period ?? todayBogotaISO().slice(0, 4));

  try {
    const snapshot = await getLegalParameterSnapshot(asOf);
    const executed = executeCalculator({
      definition,
      rawValues: input.values,
      snapshot,
    });

    if (executed.ok) {
      void recordCalculatorUsage(slug, executed.result, asOf);
    }

    return executed;
  } catch (error) {
    logger.error("Error ejecutando calculadora", {
      slug,
      error: error instanceof Error ? error.message : String(error),
    });
    return {
      ok: false,
      slug,
      error: "internal",
      message:
        "Ocurrió un error interno al calcular. Inténtalo de nuevo; si persiste, repórtalo en contacto.",
    };
  }
}

/**
 * Métrica agregada de uso. Nunca incluye valores del formulario, salario,
 * deuda ni ingresos: solo el slug y si el resultado fue válido o bloqueado.
 */
async function recordCalculatorUsage(
  slug: string,
  result: CalcResult,
  asOf: string,
): Promise<void> {
  if (process.env.NODE_ENV === "test" || process.env.DISABLE_ANALYTICS === "true") {
    return;
  }
  try {
    await prisma.analyticsEvent.create({
      data: {
        kind: result.blocked ? "calculator_blocked" : "calculator_run",
        calculatorSlug: slug,
        sessionId: randomUUID(),
        metadata: {
          period: asOf.slice(0, 4),
          blocked: Boolean(result.blocked),
        },
      },
    });
  } catch (error) {
    logger.warn("No se pudo registrar el evento de uso de calculadora", {
      error: error instanceof Error ? error.message : String(error),
    });
  }
}
