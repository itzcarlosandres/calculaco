"use server";

import { randomUUID } from "node:crypto";

import { getCalculatorBySlug } from "@/calculators/registry";
import { createParamResolver } from "@/calculators/shared/params";
import {
  blockedResult,
  gateParameters,
  type CalcResult,
} from "@/calculators/types";
import { todayBogotaISO } from "@/lib/dates";
import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import { parseMoneyInput } from "@/lib/money";
import { RATE_LIMITS, rateLimit } from "@/lib/rate-limit";
import { getLegalParameterSnapshot } from "@/services/legal-parameters.service";

import { resultToPlainText } from "./format";

/**
 * Acción de servidor que ejecuta una calculadora.
 *
 * Motivos de esta decisión (docs/ARCHITECTURE.md):
 * - Los motores no viajan al cliente: menos JavaScript y una sola fuente de verdad.
 * - El snapshot de parámetros se resuelve en el servidor con la fecha de cálculo.
 * - El input se valida con Zod antes de ejecutar (nunca se confía en el navegador).
 * - No se registran los valores introducidos: solo el slug de la calculadora.
 */

export type CalculatorRunResult =
  | {
      ok: true;
      slug: string;
      period: string;
      result: CalcResult;
      plainText: string;
      parameterSources: Array<{
        key: string;
        label: string;
        validFrom: string;
        sourceName: string | null;
        sourceUrl: string | null;
        normativeRef: string | null;
      }>;
    }
  | {
      ok: false;
      slug: string;
      error: "not-found" | "invalid-input" | "rate-limited" | "internal";
      message: string;
      fieldErrors?: Record<string, string>;
    };

function resolveCalculationDate(period: string): string {
  const today = todayBogotaISO();
  const currentYear = today.slice(0, 4);

  if (!/^\d{4}$/.test(period)) return today;
  if (period >= currentYear) return today;
  return `${period}-12-31`;
}

/**
 * Normaliza los valores numéricos antes de la validación Zod: el usuario puede
 * escribir "1.234.567,89" o "1234567.89" y ambos deben ser válidos.
 */
function normalizeValues(
  fields: readonly { name: string; type: string }[],
  values: Record<string, string>,
): Record<string, string> {
  const normalized: Record<string, string> = { ...values };

  for (const field of fields) {
    const raw = normalized[field.name];
    if (raw === undefined || raw === null || String(raw).trim() === "") continue;

    const numericType =
      field.type === "currency" ||
      field.type === "number" ||
      field.type === "integer" ||
      field.type === "percent";

    if (!numericType) continue;

    const parsed = parseMoneyInput(String(raw));
    if (parsed !== null) {
      normalized[field.name] =
        field.type === "integer" ? String(Math.round(parsed)) : String(parsed);
    }
  }

  return normalized;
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

  const parsed = definition.schema.safeParse(
    normalizeValues(definition.fields, input.values),
  );
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.join(".") || "form";
      if (!fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    return {
      ok: false,
      slug,
      error: "invalid-input",
      message: "Revisa los datos del formulario: hay valores inválidos.",
      fieldErrors,
    };
  }

  const asOf = resolveCalculationDate(input.period ?? todayBogotaISO().slice(0, 4));

  try {
    const snapshot = await getLegalParameterSnapshot(asOf);
    const resolver = createParamResolver(snapshot);
    const context = {
      ...resolver,
      referenceDate: resolver.date,
      dryRun: false,
    };

    const gate = gateParameters(definition.params, resolver);

    const result: CalcResult = gate.ok
      ? definition.calculate(parsed.data, context)
      : blockedResult(
          [...gate.missing, ...gate.pending],
          "Faltan parámetros legales verificados para este periodo. No se genera un resultado estimado.",
        );

    const parameterSources = definition.params
      .map((requirement) => snapshot.values[requirement.key])
      .filter((value): value is NonNullable<typeof value> => Boolean(value))
      .map((value) => ({
        key: value.key,
        label: value.label,
        validFrom: value.validFrom,
        sourceName: value.sourceName,
        sourceUrl: value.sourceUrl,
        normativeRef: value.normativeRef,
      }));

    // Registro de uso sin datos del usuario (requisito de privacidad).
    void recordCalculatorUsage(slug, result, asOf);

    return {
      ok: true,
      slug,
      period: snapshot.periodLabel,
      result,
      plainText: resultToPlainText(definition.name, result),
      parameterSources,
    };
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
