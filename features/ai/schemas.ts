import { z } from "zod";

/**
 * Esquemas Zod del módulo de IA. Los comparten las Server Actions (validación
 * en servidor) y los tipos de los formularios. No importan Prisma ni Next.
 */

/** Convierte `FormData` en un objeto plano de cadenas. */
export function formDataToObject(formData: FormData): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of formData.entries()) {
    if (typeof value === "string") result[key] = value;
  }
  return result;
}

export function fieldErrorsFrom(error: z.ZodError): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path[0];
    if (typeof key === "string" && !(key in errors)) {
      errors[key] = issue.message;
    }
  }
  return errors;
}

const checkboxValue = z.preprocess(
  (value) => value === true || value === "on" || value === "true" || value === "1",
  z.boolean(),
);

const optionalUsd = z.preprocess(
  (value) => {
    if (value === null || value === undefined) return null;
    if (typeof value === "string" && value.trim() === "") return null;
    return value;
  },
  z.coerce
    .number({ error: "Ingresa un número válido." })
    .min(0, "El valor no puede ser negativo.")
    .max(10_000_000, "El valor es demasiado alto.")
    .nullable(),
);

const optionalText = (maxChars: number) =>
  z.string().trim().max(maxChars, `Máximo ${maxChars} caracteres.`).optional().default("");

/** Configuración del proveedor + tarifas de referencia. */
export const providerSettingsFormSchema = z
  .object({
    baseUrl: z
      .string()
      .trim()
      .min(1, "La URL base es obligatoria.")
      .pipe(z.url({ error: "Ingresa una URL válida." }))
      .refine(
        (value) => /^https?:\/\//i.test(value),
        "La URL base debe empezar por http:// o https://.",
      ),
    model: z
      .string()
      .trim()
      .min(1, "El modelo es obligatorio.")
      .max(120, "Máximo 120 caracteres."),
    temperature: z.coerce
      .number({ error: "La temperatura debe ser numérica." })
      .min(0, "La temperatura mínima es 0.")
      .max(2, "La temperatura máxima es 2."),
    maxTokens: z.coerce
      .number({ error: "Máximo de tokens inválido." })
      .int("Debe ser un entero.")
      .min(64, "Mínimo 64 tokens.")
      .max(32_768, "Máximo 32 768 tokens."),
    timeoutMs: z.coerce
      .number({ error: "El tiempo de espera debe ser numérico." })
      .int("Debe ser un entero.")
      .min(5_000, "Mínimo 5 000 ms.")
      .max(300_000, "Máximo 300 000 ms."),
    maxRetries: z.coerce
      .number({ error: "Los reintentos deben ser numéricos." })
      .int("Debe ser un entero.")
      .min(0, "Mínimo 0 reintentos.")
      .max(5, "Máximo 5 reintentos."),
    dailyBudgetUsd: optionalUsd,
    monthlyBudgetUsd: optionalUsd,
    isEnabled: checkboxValue,
    apiKey: z.string().trim().max(300, "La API key es demasiado larga.").optional().default(""),
    pricingInputPer1MUsd: optionalUsd,
    pricingOutputPer1MUsd: optionalUsd,
  })
  .superRefine((values, ctx) => {
    const hasInput = values.pricingInputPer1MUsd !== null;
    const hasOutput = values.pricingOutputPer1MUsd !== null;
    if (hasInput !== hasOutput) {
      ctx.addIssue({
        code: "custom",
        path: ["pricingInputPer1MUsd"],
        message:
          "Configura ambas tarifas de referencia o deja las dos vacías (costo 0).",
      });
    }
    if (
      values.dailyBudgetUsd !== null &&
      values.monthlyBudgetUsd !== null &&
      values.dailyBudgetUsd > values.monthlyBudgetUsd
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["dailyBudgetUsd"],
        message: "El presupuesto diario no puede superar el mensual.",
      });
    }
  });

export type ProviderSettingsFormValues = z.infer<typeof providerSettingsFormSchema>;

/** Tipos de generación disponibles en el AI Studio (coinciden con AIJobKind). */
export const AI_STUDIO_KINDS = [
  "ARTICLE_FULL",
  "ARTICLE_OUTLINE",
  "ARTICLE_IDEAS",
  "ARTICLE_TITLES",
  "META_DESCRIPTION",
  "EXCERPT",
  "FAQ",
  "INTERNAL_LINKS",
  "REWRITE_PARAGRAPH",
  "PROOFREAD",
  "CATEGORY_DESCRIPTION",
  "CALCULATOR_DOC",
  "REFRESH_DRAFT",
] as const;

export type AIStudioKind = (typeof AI_STUDIO_KINDS)[number];

export const SEARCH_INTENTS = [
  "informacional",
  "comercial",
  "transaccional",
  "navegacional",
  "mixta",
] as const;

export const CONTENT_LENGTHS = ["800-1200", "1200-1800", "1800-2500"] as const;

const categoryValue = z
  .string()
  .trim()
  .max(120, "Máximo 120 caracteres.")
  .optional()
  .default("")
  .transform((value) => (value === "sin-categoria" ? "" : value));

export const studioFormSchema = z.object({
  kind: z.enum(AI_STUDIO_KINDS, { error: "Elige un tipo de generación." }),
  topic: z
    .string()
    .trim()
    .min(3, "El tema debe tener al menos 3 caracteres.")
    .max(300, "Máximo 300 caracteres."),
  primaryKeyword: z
    .string()
    .trim()
    .max(150, "Máximo 150 caracteres.")
    .optional()
    .default(""),
  secondaryKeywords: z
    .string()
    .trim()
    .max(500, "Máximo 500 caracteres.")
    .optional()
    .default(""),
  category: categoryValue,
  searchIntent: z.enum(SEARCH_INTENTS).optional().default("informacional"),
  length: z.enum(CONTENT_LENGTHS).optional().default("1200-1800"),
  tone: z
    .string()
    .trim()
    .max(120, "Máximo 120 caracteres.")
    .optional()
    .default("informativo, claro y verificable"),
  audience: z
    .string()
    .trim()
    .max(200, "Máximo 200 caracteres.")
    .optional()
    .default("Personas en Colombia que necesitan entender el tema"),
  sources: z.string().trim().max(6_000, "Máximo 6 000 caracteres.").optional().default(""),
  relatedCalculators: z
    .string()
    .trim()
    .max(1_000, "Máximo 1 000 caracteres.")
    .optional()
    .default(""),
  instructions: z.string().trim().max(2_000, "Máximo 2 000 caracteres.").optional().default(""),
  targetArticleId: z.string().trim().max(40).optional().default(""),
});

export type StudioFormValues = z.infer<typeof studioFormSchema>;

export const bulkFormSchema = z.object({
  kind: z.enum(AI_STUDIO_KINDS, { error: "Elige un tipo de generación." }),
  topicsText: z
    .string()
    .trim()
    .min(3, "Pega al menos un tema.")
    .max(20_000, "Máximo 20 000 caracteres por lote."),
  category: categoryValue,
  primaryKeyword: optionalText(150),
  searchIntent: z.enum(SEARCH_INTENTS).optional().default("informacional"),
  tone: optionalText(120),
  audience: optionalText(200),
  instructions: optionalText(2_000),
});

export type BulkFormValues = z.infer<typeof bulkFormSchema>;

export const jobIdSchema = z.string().trim().min(1, "Trabajo inválido.").max(40);
