"use server";

import { revalidatePath } from "next/cache";

import {
  actionFailure,
  actionSuccess,
  failureFromError,
  validationFailure,
  type AdminActionResult,
} from "@/features/admin/lib/action-result";
import {
  mediaIdSchema,
  mediaMetadataSchema,
  type MediaMetadataValues,
} from "@/features/admin/media/schemas";
import { getRequestContext } from "@/lib/auth/request-context";
import { assertPermission } from "@/lib/auth/session";
import type { ContentActor } from "@/repositories/content-admin.repository";
import {
  deleteMedia,
  updateMediaMetadata,
  uploadMedia,
} from "@/services/media";

/**
 * Server Actions de la biblioteca multimedia.
 *
 * La subida llega como `FormData` real (multipart) y se valida en el servicio:
 * allowlist de MIME, tamaño máximo y `alt` obligatorio. El archivo se guarda en
 * `MEDIA_ROOT`, nunca en `public/`.
 *
 * NOTA OPERATIVA: Next.js limita el cuerpo de una Server Action a 1 MB por
 * defecto. Para subir archivos de hasta 10 MB el proyecto debe configurar
 * `experimental.serverActions.bodySizeLimit` (por ejemplo `"12mb"`) en
 * `next.config.ts`; sin esa configuración el límite efectivo es 1 MB.
 */

async function currentActor(user: {
  id: string;
  email: string;
}): Promise<ContentActor> {
  const context = await getRequestContext();
  return {
    id: user.id,
    email: user.email,
    ipHash: context.ipHash,
    userAgent: context.userAgent,
  };
}

function revalidateMedia(): void {
  revalidatePath("/admin/multimedia");
}

export async function uploadMediaAction(
  formData: FormData,
): Promise<AdminActionResult<{ id: string; url: string }>> {
  try {
    const user = await assertPermission("media.manage");
    const actor = await currentActor(user);
    const result = await uploadMedia(actor, formData);
    if (!result.ok) return actionFailure(result.message);

    revalidateMedia();
    return actionSuccess("Archivo subido a la biblioteca.", result.data);
  } catch (error) {
    return failureFromError(error, "uploadMediaAction");
  }
}

export async function updateMediaAction(
  values: MediaMetadataValues,
): Promise<AdminActionResult<{ id: string }>> {
  try {
    const user = await assertPermission("media.manage");
    const parsed = mediaMetadataSchema.safeParse(values);
    if (!parsed.success) return validationFailure(parsed.error);

    const actor = await currentActor(user);
    const result = await updateMediaMetadata(actor, parsed.data.id, {
      altText: parsed.data.altText,
      caption: parsed.data.caption,
      credit: parsed.data.credit,
    });
    if (!result.ok) return actionFailure(result.message);

    revalidateMedia();
    return actionSuccess("Metadatos actualizados.", result.data);
  } catch (error) {
    return failureFromError(error, "updateMediaAction");
  }
}

export async function deleteMediaAction(
  mediaId: string,
): Promise<AdminActionResult<{ id: string }>> {
  try {
    const user = await assertPermission("media.manage");
    const parsed = mediaIdSchema.safeParse({ id: mediaId });
    if (!parsed.success) return validationFailure(parsed.error);

    const actor = await currentActor(user);
    const result = await deleteMedia(actor, parsed.data.id);
    if (!result.ok) return actionFailure(result.message);

    revalidateMedia();
    return actionSuccess("Archivo eliminado de la biblioteca.", result.data);
  } catch (error) {
    return failureFromError(error, "deleteMediaAction");
  }
}
