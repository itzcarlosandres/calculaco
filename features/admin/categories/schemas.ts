import { z } from "zod";

import { CALCULATOR_ICON_NAMES } from "@/features/admin/calculators/icon-names";
import {
  integerStringSchema,
  optionalText,
  requiredText,
  slugSchema,
} from "@/features/admin/lib/validation";

/**
 * Esquema de categorías del catálogo y del blog.
 *
 * El icono se limita al mapa explícito de iconos del proyecto y el color debe
 * ser un hexadecimal válido (o vacío para usar el color por defecto del tema).
 */
export const categoryFormSchema = z.object({
  name: requiredText(2, 120, "El nombre"),
  slug: slugSchema,
  description: optionalText(600, "La descripción"),
  icon: z
    .string()
    .trim()
    .refine(
      (value) => value === "" || CALCULATOR_ICON_NAMES.includes(value),
      "Selecciona un icono válido del catálogo.",
    ),
  color: z
    .string()
    .trim()
    .refine(
      (value) => value === "" || /^#[0-9a-fA-F]{6}$/.test(value),
      "El color debe ser hexadecimal de 6 dígitos, por ejemplo #2563EB.",
    ),
  kind: z.enum(["CALCULATOR", "BLOG"]),
  order: integerStringSchema("El orden", { min: 0, max: 9999 }),
  isActive: z.boolean(),
  seoTitle: optionalText(70, "El título SEO"),
  seoDescription: optionalText(180, "La meta descripción"),
});

export type CategoryFormValues = z.infer<typeof categoryFormSchema>;

export function emptyCategoryValues(): CategoryFormValues {
  return {
    name: "",
    slug: "",
    description: "",
    icon: "",
    color: "",
    kind: "CALCULATOR",
    order: "0",
    isActive: true,
    seoTitle: "",
    seoDescription: "",
  };
}

export const categoryKindLabels = {
  CALCULATOR: "Calculadoras",
  BLOG: "Blog",
} as const;
