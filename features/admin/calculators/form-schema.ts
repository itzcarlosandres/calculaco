import { z } from "zod";

import { CALCULATOR_ICON_NAMES } from "@/features/admin/calculators/icon-names";
import {
  integerStringSchema,
  optionalText,
  requiredText,
  slugSchema,
} from "@/features/admin/lib/validation";

/**
 * Esquema del formulario de calculadora (seguro para cliente).
 *
 * La validación de que `engineKey` pertenece al registro de motores vive en el
 * esquema de servidor (`schemas.ts`): así el bundle del panel no arrastra los 37
 * motores de cálculo al navegador.
 */
export const calculatorFormSchema = z.object({
  name: requiredText(3, 160, "El nombre"),
  slug: slugSchema,
  categoryId: z.string().trim().min(1, "Selecciona una categoría."),
  engineKey: z.string().trim().min(1, "Selecciona un motor registrado en el catálogo."),
  icon: z
    .string()
    .trim()
    .refine(
      (value) => CALCULATOR_ICON_NAMES.includes(value),
      "Selecciona un icono válido del catálogo.",
    ),
  shortDescription: requiredText(10, 240, "La descripción corta"),
  longDescription: optionalText(6000, "La descripción larga"),
  status: z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]),
  featured: z.boolean(),
  order: integerStringSchema("El orden", { min: 0, max: 9999 }),
  seoTitle: optionalText(70, "El título SEO"),
  seoDescription: optionalText(180, "La meta descripción"),
  contentHtml: optionalText(200_000, "La documentación HTML"),
  relatedIds: z
    .array(z.string().trim().min(1))
    .max(12, "Puedes seleccionar hasta 12 calculadoras relacionadas."),
  adExcluded: z.boolean(),
  changeNote: optionalText(240, "La nota del cambio"),
});

export type CalculatorFormValues = z.infer<typeof calculatorFormSchema>;

/** Valores iniciales del formulario de creación. */
export function emptyCalculatorValues(
  defaultCategoryId = "",
  defaultEngineKey = "",
): CalculatorFormValues {
  return {
    name: "",
    slug: "",
    categoryId: defaultCategoryId,
    engineKey: defaultEngineKey,
    icon: "Calculator",
    shortDescription: "",
    longDescription: "",
    status: "DRAFT",
    featured: false,
    order: "0",
    seoTitle: "",
    seoDescription: "",
    contentHtml: "",
    relatedIds: [],
    adExcluded: false,
    changeNote: "",
  };
}

export const calculatorStatusValues = [
  "DRAFT",
  "PUBLISHED",
  "ARCHIVED",
] as const;

export const calculatorStatusLabels: Record<
  (typeof calculatorStatusValues)[number],
  string
> = {
  DRAFT: "Borrador",
  PUBLISHED: "Publicada",
  ARCHIVED: "Archivada",
};

export { CALCULATOR_ICON_NAMES };
