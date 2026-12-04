import {
  countContactMessagesByStatus,
  findAuditTrailFor,
  findContactMessageById,
  findContactMessages,
  runInTransaction,
  updateContactMessageRow,
  writeAuditLog,
  type AdminContactMessage,
  type ContentActor,
} from "@/repositories/content-admin.repository";
import {
  CONTACT_STATUS_VALUES,
  type ContactStatusValue,
} from "@/features/admin/comments/lib/labels";
import type { ServiceResult } from "@/services/article";

/**
 * Servicio de comentarios y sugerencias (`ContactMessage`).
 *
 * - Los mensajes llegan del formulario público (con antispam y rate limit en
 *   `services/public/contact.service.ts`).
 * - El panel cambia el estado y deja una nota de gestión. La nota se guarda en
 *   `AuditLog` porque el esquema no tiene columna de notas por mensaje; así el
 *   historial queda auditado y visible en el detalle.
 *
 * LIMITACIÓN DECLARADA: este módulo **no envía correo**. Responder al
 * ciudadano requiere configurar SMTP (`MAIL_TRANSPORT=smtp` + `SMTP_*`) y un
 * buzón operativo; mientras no exista, la respuesta se hace fuera del sistema.
 * No se simula ningún envío.
 */

export async function listContactMessages(input: {
  q?: string;
  type?: string;
  status?: string;
  page: number;
  pageSize: number;
}): Promise<{ rows: AdminContactMessage[]; total: number }> {
  return findContactMessages(input);
}

export async function getContactMessage(
  id: string,
): Promise<AdminContactMessage | null> {
  return findContactMessageById(id);
}

export async function getContactMessageTrail(id: string) {
  return findAuditTrailFor("ContactMessage", id);
}

export async function getContactMessageCounts(): Promise<Record<string, number>> {
  return countContactMessagesByStatus();
}

export async function updateContactMessageStatus(
  actor: ContentActor,
  messageId: string,
  input: { status: ContactStatusValue; note: string },
): Promise<ServiceResult<{ id: string }>> {
  const current = await findContactMessageById(messageId);
  if (!current) return { ok: false, message: "El mensaje no existe." };

  if (!CONTACT_STATUS_VALUES.includes(input.status)) {
    return { ok: false, message: "El estado indicado no es válido." };
  }

  const note = input.note.trim();
  if (note.length > 500) {
    return { ok: false, message: "La nota de gestión no puede superar 500 caracteres." };
  }
  if (input.status === current.status && note === "") {
    return {
      ok: false,
      message: "Selecciona otro estado o escribe una nota de gestión para guardar.",
    };
  }

  const isClosing = input.status === "RESOLVED" || input.status === "SPAM";

  await runInTransaction(async (tx) => {
    await updateContactMessageRow(tx, messageId, {
      status: input.status,
      handledById: actor.id,
      handledAt: isClosing ? new Date() : (current.handledAt ?? new Date()),
    });
    await writeAuditLog(tx, {
      actor,
      action: "contact.update_status",
      resourceType: "ContactMessage",
      resourceId: messageId,
      before: { status: current.status, note: null },
      after: {
        status: input.status,
        note: note === "" ? null : note,
      },
    });
  });

  return { ok: true, data: { id: messageId } };
}
