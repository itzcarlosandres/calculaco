import { z } from "zod";

import {
  civilDateSchema,
  decimalStringSchema,
  optionalUrlSchema,
  requiredText,
} from "@/features/admin/lib/validation";
import { optionalCivilDateSchema } from "@/features/admin/legal-parameters/schemas";

/**
 * Registro de un valor de indicador económico (TRM, IPC, UVT…).
 *
 * El indicador (definición y fuente) ya existe; aquí solo se agrega un valor con
 * su período y fecha de verificación contra la fuente oficial.
 */
export const indicatorValueSchema = z.object({
  value: decimalStringSchema({ label: "El valor" }),
  periodLabel: requiredText(1, 60, "El período"),
  validFrom: civilDateSchema,
  sourceUrl: optionalUrlSchema,
  verifiedAt: optionalCivilDateSchema,
});

export type IndicatorValueValues = z.infer<typeof indicatorValueSchema>;

export function emptyIndicatorValueValues(defaultValidFrom = ""): IndicatorValueValues {
  return {
    value: "",
    periodLabel: "",
    validFrom: defaultValidFrom,
    sourceUrl: "",
    verifiedAt: "",
  };
}
