import { z } from "zod";

import {
  FROM_PATH_MESSAGE,
  TO_PATH_MESSAGE,
  normalizeRedirectFrom,
  normalizeRedirectTo,
} from "@/features/admin/redirects/lib/paths";

/** Esquemas de redirecciones 301/302. */

export const REDIRECT_TYPE_VALUES = ["PERMANENT_301", "TEMPORARY_302"] as const;

export const redirectFormSchema = z.object({
  fromPath: z
    .string()
    .trim()
    .min(1, "La ruta de origen es obligatoria.")
    .max(512, "La ruta de origen es demasiado larga.")
    .refine((value) => normalizeRedirectFrom(value) !== null, FROM_PATH_MESSAGE),
  toPath: z
    .string()
    .trim()
    .min(1, "La ruta de destino es obligatoria.")
    .max(512, "La ruta de destino es demasiado larga.")
    .refine((value) => normalizeRedirectTo(value) !== null, TO_PATH_MESSAGE),
  type: z.enum(REDIRECT_TYPE_VALUES, {
    error: "Selecciona el tipo de redirección (301 o 302).",
  }),
  isActive: z.boolean(),
});

export type RedirectFormValues = z.infer<typeof redirectFormSchema>;

export const redirectIdSchema = z.object({
  id: z.string().trim().min(1, "Falta el identificador de la redirección."),
});

export const redirectToggleSchema = z.object({
  id: z.string().trim().min(1, "Falta el identificador de la redirección."),
  isActive: z.boolean(),
});
