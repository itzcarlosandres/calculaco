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
  contactStatusUpdateSchema,
  type ContactStatusUpdateValues,
} from "@/features/admin/comments/schemas";
import { getRequestContext } from "@/lib/auth/request-context";
import { assertPermission } from "@/lib/auth/session";
import type { ContentActor } from "@/repositories/content-admin.repository";
import { updateContactMessageStatus } from "@/services/comment";

/**
 * Server Actions de comentarios y sugerencias.
 *
 * El panel solo cambia el estado y deja una nota de gestión (registrada en
 * `AuditLog`, que es el historial visible en el detalle). No se envía correo:
 * responder requiere SMTP operativo, que hoy no está configurado.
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

export async function updateContactStatusAction(
  values: ContactStatusUpdateValues,
): Promise<AdminActionResult<{ id: string }>> {
  try {
    const user = await assertPermission("comment.manage");
    const parsed = contactStatusUpdateSchema.safeParse(values);
    if (!parsed.success) return validationFailure(parsed.error);

    const actor = await currentActor(user);
    const result = await updateContactMessageStatus(actor, parsed.data.id, {
      status: parsed.data.status,
      note: parsed.data.note,
    });
    if (!result.ok) return actionFailure(result.message);

    revalidatePath("/admin/comentarios");
    revalidatePath(`/admin/comentarios/${parsed.data.id}`);
    return actionSuccess("Estado del mensaje actualizado.", result.data);
  } catch (error) {
    return failureFromError(error, "updateContactStatusAction");
  }
}
