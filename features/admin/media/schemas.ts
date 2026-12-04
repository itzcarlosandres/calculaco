import { z } from "zod";

import { MAX_UPLOAD_BYTES, UPLOAD_MIME_LABEL } from "@/features/admin/media/lib/mime";

/** Esquemas de la biblioteca multimedia. */

export const mediaIdSchema = z.object({
  id: z.string().trim().min(1, "Falta el identificador del archivo."),
});

export const mediaMetadataSchema = z.object({
  id: z.string().trim().min(1, "Falta el identificador del archivo."),
  altText: z
    .string()
    .trim()
    .min(3, "El texto alternativo es obligatorio (mínimo 3 caracteres).")
    .max(300, "El texto alternativo no puede superar 300 caracteres."),
  caption: z
    .string()
    .trim()
    .max(500, "El pie de foto no puede superar 500 caracteres."),
  credit: z.string().trim().max(200, "El crédito no puede superar 200 caracteres."),
});

export type MediaMetadataValues = z.infer<typeof mediaMetadataSchema>;

/** Validación de cliente para la subida (el servidor valida de nuevo). */
export function describeUploadLimits(): string {
  return `Formatos: ${UPLOAD_MIME_LABEL}. Tamaño máximo: ${Math.round(
    MAX_UPLOAD_BYTES / (1024 * 1024),
  )} MB. El texto alternativo es obligatorio.`;
}
