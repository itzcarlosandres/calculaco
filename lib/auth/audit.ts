import type { Prisma } from "@prisma/client";

import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import {
  getRequestContext,
  type RequestContext,
} from "@/lib/auth/request-context";

/**
 * Auditoría de eventos de autenticación.
 *
 * Escribe en `AuditLog` con `ipHash`/`userAgent` hasheados y nunca lanza: un
 * fallo de auditoría no debe impedir un inicio de sesión legítimo, pero sí
 * queda registrado en el log estructurado (`lib/logger.ts`).
 */

/** Catálogo de acciones de autenticación registradas en `AuditLog.action`. */
export const AUTH_AUDIT_ACTIONS = {
  loginSuccess: "auth.login.success",
  loginFailed: "auth.login.failed",
  loginLocked: "auth.login.locked",
  loginRateLimited: "auth.login.rate_limited",
  loginTwoFactorRequired: "auth.login.two_factor_required",
  logout: "auth.logout",
  twoFactorChallengeCreated: "auth.two_factor.challenge_created",
  twoFactorEnrollmentStarted: "auth.two_factor.enrollment_started",
  twoFactorEnabled: "auth.two_factor.enabled",
  twoFactorDisabled: "auth.two_factor.disabled",
  twoFactorFailed: "auth.two_factor.failed",
  recoveryCodesRegenerated: "auth.two_factor.recovery_codes_regenerated",
  recoveryCodeUsed: "auth.two_factor.recovery_code_used",
  passwordResetRequested: "auth.password_reset.requested",
  passwordResetCompleted: "auth.password_reset.completed",
  passwordChanged: "auth.password.changed",
  sessionRevoked: "auth.session.revoked",
  sessionsRevokedAll: "auth.sessions.revoked_all",
} as const;

export type AuthAuditAction =
  (typeof AUTH_AUDIT_ACTIONS)[keyof typeof AUTH_AUDIT_ACTIONS];

export type AuthAuditInput = {
  actorId?: string | null;
  actorEmail?: string | null;
  action: AuthAuditAction | string;
  /** Datos adicionales; se guardan en la columna JSON `after`. */
  metadata?: Record<string, unknown>;
  resourceType?: string;
  resourceId?: string | null;
  /** Contexto ya resuelto (evita leer `headers()` dos veces). */
  context?: RequestContext;
};

/**
 * Registra un evento de autenticación. Nunca lanza.
 */
export async function recordAuthAudit(input: AuthAuditInput): Promise<void> {
  try {
    const context = input.context ?? (await getRequestContext());
    const metadata = input.metadata
      ? (JSON.parse(JSON.stringify(input.metadata)) as Prisma.InputJsonValue)
      : undefined;

    await prisma.auditLog.create({
      data: {
        actorId: input.actorId ?? null,
        actorEmail: input.actorEmail ?? null,
        action: input.action,
        resourceType: input.resourceType ?? "Auth",
        resourceId: input.resourceId ?? null,
        after: metadata,
        ipHash: context.ipHash,
        userAgent: context.userAgent,
      },
    });
  } catch (error) {
    logger.warn("No se pudo registrar el evento de auditoría de autenticación", {
      action: input.action,
      error,
    });
  }
}
