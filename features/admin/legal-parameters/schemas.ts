import { z } from "zod";

import {
  civilDateSchema,
  decimalStringSchema,
  optionalText,
  optionalUrlSchema,
  requiredText,
} from "@/features/admin/lib/validation";

/** Fecha civil opcional: `""` significa "sin fecha". */
export const optionalCivilDateSchema = z
  .string()
  .trim()
  .refine(
    (value) => value === "" || civilDateSchema.safeParse(value).success,
    "La fecha debe tener el formato AAAA-MM-DD y existir en el calendario.",
  );

/**
 * Nueva versión de un parámetro legal.
 *
 * Una versión VERIFIED exige valor (o texto), fuente y fecha de verificación:
 * la regla del proyecto es no publicar cifras sin respaldo verificable.
 */
export const legalParameterVersionSchema = z
  .object({
    value: decimalStringSchema({ label: "El valor", allowEmpty: true }),
    textValue: optionalText(500, "El valor de texto"),
    status: z.enum(["VERIFIED", "PENDING_REVIEW", "DEPRECATED"]),
    validFrom: civilDateSchema,
    validTo: optionalCivilDateSchema,
    sourceName: optionalText(240, "La fuente"),
    sourceUrl: optionalUrlSchema,
    normativeRef: optionalText(240, "La referencia normativa"),
    verifiedAt: optionalCivilDateSchema,
    changeNote: requiredText(3, 240, "La nota del cambio"),
  })
  .superRefine((data, ctx) => {
    if (data.validTo !== "" && data.validTo < data.validFrom) {
      ctx.addIssue({
        code: "custom",
        path: ["validTo"],
        message: "La fecha de fin no puede ser anterior a la fecha de inicio.",
      });
    }

    if (data.status === "VERIFIED") {
      if (data.value === "" && data.textValue === "") {
        ctx.addIssue({
          code: "custom",
          path: ["value"],
          message: "Una versión verificada debe tener un valor numérico o de texto.",
        });
      }
      if (data.sourceName === "" && data.sourceUrl === "") {
        ctx.addIssue({
          code: "custom",
          path: ["sourceName"],
          message: "Una versión verificada debe indicar la fuente oficial.",
        });
      }
      if (data.verifiedAt === "") {
        ctx.addIssue({
          code: "custom",
          path: ["verifiedAt"],
          message: "Indica la fecha en que se verificó contra la fuente oficial.",
        });
      }
    }
  });

export type LegalParameterVersionValues = z.infer<typeof legalParameterVersionSchema>;

export function emptyLegalParameterVersionValues(): LegalParameterVersionValues {
  return {
    value: "",
    textValue: "",
    status: "PENDING_REVIEW",
    validFrom: "",
    validTo: "",
    sourceName: "",
    sourceUrl: "",
    normativeRef: "",
    verifiedAt: "",
    changeNote: "",
  };
}

export const legalParameterStatusLabels = {
  VERIFIED: "Verificado",
  PENDING_REVIEW: "Pendiente de revisión",
  DEPRECATED: "Obsoleto",
} as const;

export const paramUnitLabels: Record<string, string> = {
  COP: "Pesos colombianos (COP)",
  PERCENT: "Porcentaje",
  NUMBER: "Número",
  DAYS: "Días",
  HOURS: "Horas",
  UVT: "UVT",
  DATE: "Fecha",
  TEXT: "Texto",
};
