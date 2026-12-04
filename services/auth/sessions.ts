import {
  listActiveSessionRecords,
  revokeAllSessionRecords,
  revokeSessionRecord,
  type SessionRecord,
} from "@/lib/auth/session-store";
import {
  AUTH_AUDIT_ACTIONS,
  recordAuthAudit,
} from "@/lib/auth/audit";

/**
 * Servicio de sesiones activas para el panel administrativo.
 *
 * `lib/auth/*` guarda la lógica de persistencia y `services/*` expone la API que
 * consumen las páginas y Server Actions del panel (nunca al revés).
 */

export type ActiveSessionSummary = {
  id: string;
  createdAt: Date;
  lastSeenAt: Date | null;
  expires: Date;
  /** Hash de la IP de origen; nunca la IP en claro. */
  ipHash: string | null;
  userAgent: string | null;
  twoFactorVerified: boolean;
  /** `true` si corresponde a la sesión que está haciendo la consulta. */
  current: boolean;
};

function toSummary(
  record: SessionRecord,
  currentSessionId?: string,
): ActiveSessionSummary {
  return {
    id: record.id,
    createdAt: record.createdAt,
    lastSeenAt: record.lastSeenAt,
    expires: record.expires,
    ipHash: record.ipHash,
    userAgent: record.userAgent,
    twoFactorVerified: record.twoFactorVerified,
    current: record.id === currentSessionId,
  };
}

/** Lista las sesiones activas (no revocadas y sin expirar) de un usuario. */
export async function listActiveSessions(
  userId: string,
  options: { currentSessionId?: string } = {},
): Promise<ActiveSessionSummary[]> {
  const records = await listActiveSessionRecords(userId);
  return records.map((record) => toSummary(record, options.currentSessionId));
}

/**
 * Revoca una sesión concreta. Devuelve `false` si no existía o ya estaba
 * revocada. Si se pasa `actor`, el evento queda auditado.
 */
export async function revokeSession(
  id: string,
  options: { actor?: { id: string; email: string } } = {},
): Promise<boolean> {
  const revoked = await revokeSessionRecord(id);

  if (revoked && options.actor) {
    await recordAuthAudit({
      actorId: options.actor.id,
      actorEmail: options.actor.email,
      action: AUTH_AUDIT_ACTIONS.sessionRevoked,
      resourceType: "Session",
      resourceId: id,
    });
  }

  return revoked;
}

/**
 * Revoca todas las sesiones de un usuario, opcionalmente conservando la actual.
 * Devuelve el número de sesiones revocadas.
 */
export async function revokeAllSessions(
  userId: string,
  options: {
    exceptSessionId?: string;
    actor?: { id: string; email: string };
  } = {},
): Promise<number> {
  const revoked = await revokeAllSessionRecords(userId, {
    exceptSessionId: options.exceptSessionId,
  });

  if (revoked > 0 && options.actor) {
    await recordAuthAudit({
      actorId: options.actor.id,
      actorEmail: options.actor.email,
      action: AUTH_AUDIT_ACTIONS.sessionsRevokedAll,
      resourceType: "User",
      resourceId: userId,
      metadata: {
        revoked,
        exceptSessionId: options.exceptSessionId ?? null,
      },
    });
  }

  return revoked;
}
