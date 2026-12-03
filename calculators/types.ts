import type { ZodType } from "zod";

import type { CivilDate } from "@/lib/dates";
import type { LegalParameterSnapshot } from "@/types/legal-parameters";

/**
 * Contrato de los motores de cálculo.
 *
 * Principios (docs/CALCULATORS.md):
 * 1. Los motores son funciones puras: mismo input + mismos parámetros → mismo resultado.
 * 2. No importan Next.js, Prisma ni red. Se pueden ejecutar en servidor, en cliente y en pruebas.
 * 3. La IA nunca calcula: solo redacta.
 * 4. Si falta un parámetro legal obligatorio, el resultado se bloquea en lugar de estimar.
 */

export type CalculatorCategory =
  | "laboral"
  | "financiera"
  | "tributaria"
  | "herramientas";

export type CalculatorCategoryInfo = {
  slug: CalculatorCategory;
  name: string;
  description: string;
  icon: string;
};

export const CALCULATOR_CATEGORIES: CalculatorCategoryInfo[] = [
  {
    slug: "laboral",
    name: "Laboral",
    description:
      "Liquidaciones, prestaciones sociales, aportes y recargos de nómina en Colombia.",
    icon: "Briefcase",
  },
  {
    slug: "financiera",
    name: "Financiera",
    description:
      "Créditos, intereses, ahorro, inversión y conversión de tasas.",
    icon: "Landmark",
  },
  {
    slug: "tributaria",
    name: "Tributaria",
    description: "IVA, GMF, UVT y retenciones con valores oficiales.",
    icon: "Receipt",
  },
  {
    slug: "herramientas",
    name: "Herramientas",
    description: "Fechas, edad, días hábiles, festivos y conversiones.",
    icon: "Wrench",
  },
];

export type FieldType =
  | "currency"
  | "number"
  | "integer"
  | "percent"
  | "date"
  | "select"
  | "boolean";

export type FieldOption = { value: string; label: string };

export type FieldSpec = {
  name: string;
  label: string;
  type: FieldType;
  help?: string;
  placeholder?: string;
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
  options?: FieldOption[];
  defaultValue?: string | number | boolean;
  required?: boolean;
  advanced?: boolean;
};

export type MetricFormat =
  | "currency"
  | "number"
  | "percent"
  | "days"
  | "text";

export type Metric = {
  label: string;
  value: number | string;
  format: MetricFormat;
  hint?: string;
  emphasis?: "primary" | "positive" | "warning" | "neutral";
};

export type BreakdownRow = {
  label: string;
  value?: number | string;
  format?: MetricFormat;
  note?: string;
  indent?: boolean;
  total?: boolean;
};

export type ChartSpec = {
  type: "line" | "bar" | "area" | "pie";
  labels: string[];
  series: Array<{ name: string; data: number[] }>;
  valueFormat?: "currency" | "number" | "percent";
  caption?: string;
};

export type CalcWarning = {
  message: string;
  severity: "info" | "warning" | "danger";
};

export type ParamRequirement = {
  key: string;
  label: string;
  /** Si es obligatorio y no está disponible, el cálculo se bloquea. */
  required?: boolean;
};

export type ParamStatus = "ok" | "pending_review" | "missing";

export type ResolvedParam = {
  status: ParamStatus;
  value: number | null;
  textValue: string | null;
  sourceUrl: string | null;
  validFrom: string | null;
};

export type ParamResolver = {
  /** Lee un parámetro sin lanzar. */
  get(key: string): ResolvedParam;
  /** Devuelve el valor o `null` si no está disponible. */
  require(key: string): number | null;
  /** Devuelve el valor o lanza un error de programación (uso en motores con validación previa). */
  valueOf(key: string): number;
  has(key: string): boolean;
  /** Etiqueta del periodo resuelto, p. ej. "2026". */
  periodLabel: string;
  /** Fecha de referencia del cálculo. */
  date: CivilDate;
  /** Snapshot completo (para auditoría del resultado). */
  snapshot: LegalParameterSnapshot;
};

export type CalcContext = ParamResolver & {
  /** Fecha de referencia del cálculo (fecha civil de Colombia). */
  referenceDate: CivilDate;
  /** True cuando el motor se ejecuta en un contexto de solo lectura (pruebas). */
  dryRun?: boolean;
};

export type CalcBlocked = {
  reason: string;
  missingParams: string[];
};

export type CalcResult = {
  headline: Metric[];
  breakdown: BreakdownRow[];
  chart?: ChartSpec;
  notes: string[];
  warnings: CalcWarning[];
  /** Presente solo cuando el cálculo no puede realizarse con datos oficiales. */
  blocked?: CalcBlocked;
  /** Resumen en texto plano para copiar/compartir. */
  summary?: string;
};

export type FormulaDoc = {
  title: string;
  expression: string;
  explanation: string;
};

export type ExampleDoc = {
  title: string;
  inputs: Record<string, string | number>;
  result: string;
  explanation?: string;
};

export type FaqDoc = { question: string; answer: string };

export type SourceDoc = {
  label: string;
  url?: string;
  normativeRef?: string;
};

export type CalculatorInput = Record<string, unknown>;

export type CalculatorDefinition<TInput extends CalculatorInput = CalculatorInput> = {
  slug: string;
  category: CalculatorCategory;
  name: string;
  /** Descripción corta (tarjetas, listados). */
  shortDescription: string;
  /** Texto introductorio largo para la página (1–2 párrafos). */
  intro: string;
  heading?: string;
  /** Nombre del icono Lucide. */
  icon: string;
  /** Clave registrada en base de datos (Calculator.engineKey). */
  engineKey: string;
  fields: FieldSpec[];
  schema: ZodType<TInput>;
  params: ParamRequirement[];
  calculate: (input: TInput, context: CalcContext) => CalcResult;
  formulas: FormulaDoc[];
  examples: ExampleDoc[];
  faqs: FaqDoc[];
  sources: SourceDoc[];
  /** Fecha ISO de última revisión humana del contenido. */
  lastReviewedAt: string;
  /** Slugs de calculadoras relacionadas. */
  related: string[];
};

/** Tipo borrado usado en el registro (el tipado fuerte vive en cada módulo). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyCalculatorDefinition = CalculatorDefinition<any>;

/**
 * Resultado bloqueado: se usa cuando un parámetro legal obligatorio está
 * pendiente de verificación. Nunca se devuelve una cifra estimada.
 */
export function blockedResult(
  missingParams: string[],
  message = "Esta calculadora necesita parámetros legales que aún no están verificados con fuente oficial.",
): CalcResult {
  return {
    headline: [],
    breakdown: [],
    notes: [],
    warnings: [],
    blocked: { reason: message, missingParams },
  };
}

export type ParamGate = {
  ok: boolean;
  missing: string[];
  pending: string[];
  context: CalcContext | null;
};

/**
 * Verifica que todos los parámetros obligatorios estén disponibles antes de
 * calcular. Devuelve el contexto listo o la lista de faltantes.
 */
export function gateParameters(
  requirements: readonly ParamRequirement[],
  context: ParamResolver,
): ParamGate {
  const missing: string[] = [];
  const pending: string[] = [];

  for (const requirement of requirements) {
    if (requirement.required === false) continue;
    const resolved = context.get(requirement.key);
    if (resolved.status === "missing") missing.push(requirement.key);
    if (resolved.status === "pending_review") pending.push(requirement.key);
  }

  const ok = missing.length === 0 && pending.length === 0;
  return {
    ok,
    missing,
    pending,
    context: ok ? { ...context, referenceDate: context.date } : null,
  };
}
