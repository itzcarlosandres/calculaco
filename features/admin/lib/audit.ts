import type { Prisma } from "@prisma/client";

import { getRequestContext } from "@/lib/auth/request-context";
import type { SessionUser } from "@/types/auth";

/**
 * Escritura de auditoría de las mutaciones del panel.
 *
 * Regla de la tarea: toda Server Action que modifica datos escribe el
 * `AuditLog` **en la misma transacción** que el cambio. Este módulo recibe el
 * `TransactionClient` para que el llamador lo incluya dentro de
 * `prisma.$transaction(async (tx) => { ... })`.
 *
 * `before`/`after` se serializan a JSON y se construyen de forma explícita: nunca
 * se incluyen contraseñas, hashes ni tokens (ver `docs/SECURITY.md`).
 */

export type AuditTransaction = Prisma.TransactionClient;

export type AuditPayload = {
  actor: Pick<SessionUser, "id" | "email">;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  before?: unknown;
  after?: unknown;
  metadata?: Record<string, unknown>;
  /** Contexto ya resuelto; si falta, se lee de `headers()` fuera de la transacción. */
  context?: { ipHash: string | null; userAgent: string | null };
};

function toJson(value: unknown): Prisma.InputJsonValue | undefined {
  if (value === undefined || value === null) return undefined;
  const plain = JSON.parse(JSON.stringify(value)) as unknown;
  if (plain === null) return undefined;
  return plain as Prisma.InputJsonValue;
}

export async function currentAuditContext(): Promise<{
  ipHash: string | null;
  userAgent: string | null;
}> {
  const context = await getRequestContext();
  return { ipHash: context.ipHash, userAgent: context.userAgent };
}

/** Crea la fila `AuditLog` dentro de la transacción del cambio. */
export async function writeAuditLog(
  tx: AuditTransaction,
  payload: AuditPayload,
): Promise<void> {
  const context = payload.context ?? (await currentAuditContext());

  await tx.auditLog.create({
    data: {
      actorId: payload.actor.id,
      actorEmail: payload.actor.email,
      action: payload.action,
      resourceType: payload.resourceType,
      resourceId: payload.resourceId ?? null,
      before: toJson(payload.before),
      after: toJson(payload.after),
      ipHash: context.ipHash,
      userAgent: context.userAgent,
    },
  });
}

/** Acciones auditadas del panel (cadenas estables, usadas por los filtros). */
export const ADMIN_AUDIT_ACTIONS = {
  calculatorCreate: "admin.calculator.create",
  calculatorUpdate: "admin.calculator.update",
  categoryCreate: "admin.category.create",
  categoryUpdate: "admin.category.update",
  categoryDelete: "admin.category.delete",
  legalParameterVersionCreate: "admin.legal_parameter.version.create",
  indicatorValueCreate: "admin.indicator.value.create",
  userCreate: "admin.user.create",
  userUpdate: "admin.user.update",
  userRolesUpdate: "admin.user.roles.update",
  userStatusUpdate: "admin.user.status.update",
  userSessionsRevoked: "admin.user.sessions.revoked",
  settingsUpdate: "admin.settings.update",
  backupRequested: "admin.backup.requested",
} as const;

export type AdminAuditAction =
  (typeof ADMIN_AUDIT_ACTIONS)[keyof typeof ADMIN_AUDIT_ACTIONS];
