import { z } from "zod";

import {
  EDITABLE_ARTICLE_STATUSES,
  type EditableArticleStatus,
} from "@/features/admin/articles/lib/status";
import { SLUG_VALIDATION_MESSAGE } from "@/features/admin/articles/lib/slug";
import { optionalUrlSchema } from "@/features/admin/lib/validation";
import { MAX_FAQS, MAX_REFERENCES } from "@/features/admin/articles/lib/content";

/**
 * Esquemas del artículo en el panel.
 *
 * Se comparten entre el formulario (cliente, con react-hook-form) y la Server
 * Action (servidor), de modo que la validación es idéntica en ambos lados. El
 * HTML se valida aquí por longitud y se sanitiza en el servicio antes de guardar.
 */

export const articleSlugField = z
  .string()
  .trim()
  .max(120, "El slug no puede superar los 120 caracteres.")
  .refine(
    (value) => value === "" || /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value),
    SLUG_VALIDATION_MESSAGE,
  );

export const faqSchema = z.object({
  question: z
    .string()
    .trim()
    .max(300, "La pregunta no puede superar 300 caracteres."),
  answer: z
    .string()
    .trim()
    .max(2000, "La respuesta no puede superar 2000 caracteres."),
});

export const referenceSchema = z.object({
  title: z
    .string()
    .trim()
    .max(300, "El título de la referencia no puede superar 300 caracteres."),
  url: z.string().trim().max(2048, "La URL de la referencia es demasiado larga."),
  source: z
    .string()
    .trim()
    .max(200, "La fuente no puede superar 200 caracteres."),
});

export const articleFormSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, "El título es obligatorio (mínimo 3 caracteres).")
    .max(200, "El título no puede superar los 200 caracteres."),
  slug: articleSlugField,
  excerpt: z
    .string()
    .trim()
    .max(500, "El extracto no puede superar los 500 caracteres."),
  contentHtml: z
    .string()
    .max(500_000, "El contenido es demasiado largo para guardarlo.")
    .refine(
      (value) => value.trim() === "" || /<[a-z][\s\S]*>/i.test(value),
      "El contenido debe generarse con el editor.",
    ),
  categoryId: z.string().trim().max(40),
  tagNames: z
    .array(z.string().trim().max(60, "Cada etiqueta admite hasta 60 caracteres."))
    .max(30, "Un artículo admite hasta 30 etiquetas."),
  featuredMediaId: z.string().trim().max(40),
  status: z.enum(EDITABLE_ARTICLE_STATUSES, {
    error: "Selecciona un estado válido.",
  }),
  /** `datetime-local` en hora de Colombia (`2026-12-24T08:30`) o vacío. */
  scheduledAt: z
    .string()
    .trim()
    .max(30, "La fecha de programación no es válida."),
  seoTitle: z
    .string()
    .trim()
    .max(70, "El título SEO no debería superar los 70 caracteres."),
  seoDescription: z
    .string()
    .trim()
    .max(200, "La metadescripción no debería superar los 200 caracteres."),
  canonicalUrl: optionalUrlSchema,
  ogImage: optionalUrlSchema,
  faqs: z.array(faqSchema).max(MAX_FAQS, `Máximo ${MAX_FAQS} preguntas frecuentes.`),
  references: z
    .array(referenceSchema)
    .max(MAX_REFERENCES, `Máximo ${MAX_REFERENCES} referencias.`),
  calculatorIds: z
    .array(z.string().trim().max(40))
    .max(20, "Máximo 20 calculadoras relacionadas."),
  changeNote: z
    .string()
    .trim()
    .max(300, "La nota de cambio no puede superar los 300 caracteres."),
});

export type ArticleFormValues = z.infer<typeof articleFormSchema>;

export const articleIdSchema = z.object({
  id: z.string().trim().min(1, "Falta el identificador del artículo."),
});

export const revisionRestoreSchema = z.object({
  articleId: z.string().trim().min(1),
  revisionId: z.string().trim().min(1),
  note: z.string().trim().max(300).optional().default(""),
});

export const statusPermissionCopy: Record<EditableArticleStatus, string> = {
  DRAFT: "",
  PENDING_REVIEW: "",
  APPROVED: "aprobar artículos",
  SCHEDULED: "publicar artículos",
  PUBLISHED: "publicar artículos",
  ARCHIVED: "",
};
