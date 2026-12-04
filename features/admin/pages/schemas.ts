import { z } from "zod";

import { SLUG_VALIDATION_MESSAGE } from "@/features/admin/articles/lib/slug";

/** Esquemas de las páginas administrables. */

export const PAGE_STATUS_VALUES = ["DRAFT", "PUBLISHED", "ARCHIVED"] as const;

export const pageSlugField = z
  .string()
  .trim()
  .max(120, "El slug no puede superar los 120 caracteres.")
  .refine(
    (value) => value === "" || /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value),
    SLUG_VALIDATION_MESSAGE,
  );

export const pageFormSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, "El título es obligatorio.")
    .max(200, "El título no puede superar los 200 caracteres."),
  slug: pageSlugField,
  contentHtml: z
    .string()
    .max(500_000, "El contenido es demasiado largo para guardarlo."),
  status: z.enum(PAGE_STATUS_VALUES, { error: "Selecciona un estado válido." }),
  seoTitle: z
    .string()
    .trim()
    .max(70, "El título SEO no debería superar los 70 caracteres."),
  seoDescription: z
    .string()
    .trim()
    .max(200, "La metadescripción no debería superar los 200 caracteres."),
  noindex: z.boolean(),
  changeNote: z
    .string()
    .trim()
    .max(300, "La nota de cambio no puede superar los 300 caracteres."),
});

export type PageFormValues = z.infer<typeof pageFormSchema>;

export const pageIdSchema = z.object({
  id: z.string().trim().min(1, "Falta el identificador de la página."),
});
