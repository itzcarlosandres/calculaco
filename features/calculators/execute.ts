import { createParamResolver } from "@/calculators/shared/params";
import {
  blockedResult,
  gateParameters,
  type AnyCalculatorDefinition,
  type CalcResult,
} from "@/calculators/types";
import { resultToPlainText } from "@/features/calculators/format";
import { parseMoneyInput } from "@/lib/money";
import type { LegalParameterSnapshot } from "@/types/legal-parameters";

/**
 * Ejecución de una calculadora, independiente del transporte.
 *
 * Se usa desde la Server Action (interacción del usuario en el navegador) y desde
 * el Server Component de la página (para renderizar el resultado inicial en el
 * HTML). Así el usuario ve un resultado sin esperar a la hidratación, se mejora
 * el LCP y no hay parpadeo.
 *
 * El motor sigue siendo puro: esta capa solo normaliza, valida, resuelve
 * parámetros y serializa.
 */

export type ExecutedCalculator =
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
      error: "invalid-input";
      message: string;
      fieldErrors: Record<string, string>;
    };

/** Normaliza importes escritos a la colombiana antes de la validación Zod. */
export function normalizeValues(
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

export function executeCalculator(options: {
  definition: AnyCalculatorDefinition;
  rawValues: Record<string, string>;
  snapshot: LegalParameterSnapshot;
}): ExecutedCalculator {
  const { definition, rawValues, snapshot } = options;

  const parsed = definition.schema.safeParse(
    normalizeValues(definition.fields, rawValues),
  );

  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.join(".") || "form";
      if (!fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    return {
      ok: false,
      slug: definition.slug,
      error: "invalid-input",
      message: "Revisa los datos del formulario: hay valores inválidos.",
      fieldErrors,
    };
  }

  const resolver = createParamResolver(snapshot);
  const context = { ...resolver, referenceDate: resolver.date, dryRun: false };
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

  return {
    ok: true,
    slug: definition.slug,
    period: snapshot.periodLabel,
    result,
    plainText: resultToPlainText(definition.name, result),
    parameterSources,
  };
}
