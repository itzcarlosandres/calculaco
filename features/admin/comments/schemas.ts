import { z } from "zod";

import {
  CONTACT_STATUS_VALUES,
  CONTACT_TYPE_VALUES,
} from "@/features/admin/comments/lib/labels";

/** Esquemas de gestión de comentarios y sugerencias. */

export const contactStatusUpdateSchema = z.object({
  id: z.string().trim().min(1, "Falta el identificador del mensaje."),
  status: z.enum(CONTACT_STATUS_VALUES, {
    error: "Selecciona un estado válido.",
  }),
  note: z
    .string()
    .trim()
    .max(500, "La nota de gestión no puede superar los 500 caracteres."),
});

export type ContactStatusUpdateValues = z.infer<typeof contactStatusUpdateSchema>;

export const contactStatusFilterValues = [
  "ALL",
  ...CONTACT_STATUS_VALUES,
] as const;

export const contactTypeFilterValues = ["ALL", ...CONTACT_TYPE_VALUES] as const;
