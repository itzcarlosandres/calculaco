import { prisma } from "@/lib/db";
import { hashPassword, hashToken, randomToken } from "@/lib/crypto";
import { siteUrl } from "@/lib/env";
import { logger } from "@/lib/logger";
import { rateLimit, RATE_LIMITS } from "@/lib/rate-limit";
import { escapeHtml, sendMail } from "@/lib/mail";
import { AUTH_AUDIT_ACTIONS, recordAuthAudit } from "@/lib/auth/audit";
import { PASSWORD_RESET_TTL_MS } from "@/lib/auth/constants";
import type { PasswordResetFailureReason } from "@/lib/auth/errors";
import { evaluatePasswordPolicy } from "@/lib/auth/password-policy";
import { getRequestContext } from "@/lib/auth/request-context";
import { normalizeEmail } from "@/lib/auth/types";
import { revokeAllSessionRecords } from "@/lib/auth/session-store";

/**
 * Recuperación de contraseña con token de un solo uso.
 *
 * Seguridad:
 * - El token en claro solo viaja por correo; en la base de datos se guarda
 *   `hashToken(token)` (SHA-256 con `AUTH_SECRET`).
 * - Vida de 1 hora y un solo uso: al usarse se marca `usedAt` y se invalidan
 *   todos los tokens pendientes y todas las sesiones del usuario.
 * - Sin enumeración de usuarios: `requestPasswordReset` responde igual exista o
 *   no el correo (y también cuando se supera el límite de tasa).
 * - Límite de tasa por correo+IP (`RATE_LIMITS.passwordReset`).
 */

export type PasswordResetRequestResult = { ok: true };

export type PasswordResetTokenValidation =
  | { valid: true; email: string }
  | { valid: false; reason: PasswordResetFailureReason };

export type PasswordResetConfirmation =
  | { ok: true }
  | {
      ok: false;
      reason: PasswordResetFailureReason;
      message: string;
      issues?: string[];
    };

const RESET_PATH = "/restablecer-contrasena";

function buildResetUrl(token: string): string {
  return `${siteUrl()}${RESET_PATH}/${encodeURIComponent(token)}`;
}

function buildResetEmail(input: {
  name: string;
  email: string;
  resetUrl: string;
}): { subject: string; text: string; html: string } {
  const subject = "Restablece tu contraseña de CalculaCO";
  const text = [
    `Hola ${input.name || input.email}:`,
    "",
    "Recibimos una solicitud para restablecer la contraseña de tu cuenta en CalculaCO.",
    "Abre este enlace para crear una contraseña nueva (válido durante 1 hora y un solo uso):",
    "",
    input.resetUrl,
    "",
    "Si no solicitaste este cambio, ignora este mensaje: tu contraseña actual sigue siendo válida.",
  ].join("\n");

  const html = [
    `<p>Hola ${escapeHtml(input.name || input.email)}:</p>`,
    "<p>Recibimos una solicitud para restablecer la contraseña de tu cuenta en CalculaCO.</p>",
    `<p><a href="${escapeHtml(input.resetUrl)}">Crear una contraseña nueva</a></p>`,
    "<p>El enlace es válido durante 1 hora y solo puede usarse una vez.</p>",
    "<p>Si no solicitaste este cambio, ignora este mensaje: tu contraseña actual sigue siendo válida.</p>",
  ].join("");

  return { subject, text, html };
}

/**
 * Solicita el restablecimiento. Responde siempre `{ ok: true }` para no revelar
 * si el correo pertenece a una cuenta.
 */
export async function requestPasswordReset(
  email: string,
): Promise<PasswordResetRequestResult> {
  const context = await getRequestContext();
  const normalizedEmail = normalizeEmail(email);

  const limit = rateLimit(
    `password-reset:${normalizedEmail}:${context.ipHash ?? "sin-ip"}`,
    RATE_LIMITS.passwordReset,
  );

  if (!limit.ok) {
    logger.warn("Solicitud de restablecimiento limitada por tasa", {
      emailLength: normalizedEmail.length,
    });
    return { ok: true };
  }

  const user = await prisma.user.findFirst({
    where: { email: { equals: normalizedEmail, mode: "insensitive" } },
    select: { id: true, email: true, name: true, status: true },
  });

  if (!user || user.status !== "ACTIVE") {
    // Misma respuesta y sin efectos: evita enumeración de cuentas.
    return { ok: true };
  }

  const token = randomToken(32);
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + PASSWORD_RESET_TTL_MS);

  await prisma.$transaction([
    // Solo puede haber un enlace vigente por usuario.
    prisma.passwordResetToken.updateMany({
      where: { userId: user.id, usedAt: null },
      data: { usedAt: new Date() },
    }),
    prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt,
        requestedIp: context.ipHash,
      },
    }),
  ]);

  const resetUrl = buildResetUrl(token);
  const mail = buildResetEmail({
    name: user.name,
    email: user.email,
    resetUrl,
  });

  try {
    await sendMail({ to: user.email, ...mail });
  } catch (error) {
    // El fallo de correo no debe confirmar ni negar la existencia de la cuenta.
    logger.error("No se pudo enviar el correo de restablecimiento", {
      error,
      userId: user.id,
    });
  }

  await recordAuthAudit({
    actorId: user.id,
    actorEmail: user.email,
    action: AUTH_AUDIT_ACTIONS.passwordResetRequested,
    resourceType: "PasswordResetToken",
    metadata: { expiresAt: expiresAt.toISOString() },
    context,
  });

  return { ok: true };
}

type ResetTokenRow = {
  id: string;
  userId: string;
  usedAt: Date | null;
  expiresAt: Date;
  user: { email: string; status: "ACTIVE" | "SUSPENDED" | "INVITED" };
};

async function loadResetToken(token: string): Promise<ResetTokenRow | null> {
  if (!token || token.length < 20) return null;
  return prisma.passwordResetToken.findUnique({
    where: { tokenHash: hashToken(token) },
    select: {
      id: true,
      userId: true,
      usedAt: true,
      expiresAt: true,
      user: { select: { email: true, status: true } },
    },
  });
}

function validateRow(row: ResetTokenRow | null): PasswordResetTokenValidation {
  if (!row) return { valid: false, reason: "invalid-token" };
  if (row.usedAt) return { valid: false, reason: "used-token" };
  if (row.expiresAt.getTime() <= Date.now()) {
    return { valid: false, reason: "expired-token" };
  }
  if (row.user.status !== "ACTIVE") {
    return { valid: false, reason: "inactive-user" };
  }
  return { valid: true, email: row.user.email };
}

/** Valida un enlace antes de mostrar el formulario (no consume el token). */
export async function validatePasswordResetToken(
  token: string,
): Promise<PasswordResetTokenValidation> {
  const row = await loadResetToken(token);
  return validateRow(row);
}

/**
 * Confirma el restablecimiento: cambia la contraseña, consume el token y
 * revoca todas las sesiones activas del usuario.
 */
export async function confirmPasswordReset(
  token: string,
  password: string,
): Promise<PasswordResetConfirmation> {
  const row = await loadResetToken(token);
  const validation = validateRow(row);
  if (!validation.valid) {
    return {
      ok: false,
      reason: validation.reason,
      message:
        validation.reason === "expired-token"
          ? "El enlace expiró. Solicita uno nuevo."
          : "El enlace no es válido o ya fue usado. Solicita uno nuevo.",
    };
  }

  const policy = evaluatePasswordPolicy(password, validation.email);
  if (!policy.ok) {
    return {
      ok: false,
      reason: "weak-password",
      message: policy.issues[0] ?? "La contraseña no cumple la política.",
      issues: policy.issues,
    };
  }

  const activeRow = row as ResetTokenRow;
  const passwordHash = await hashPassword(password);
  const context = await getRequestContext();

  await prisma.$transaction([
    prisma.user.update({
      where: { id: activeRow.userId },
      data: {
        passwordHash,
        failedLoginCount: 0,
        lockedUntil: null,
      },
    }),
    prisma.passwordResetToken.update({
      where: { id: activeRow.id },
      data: { usedAt: new Date() },
    }),
    // Un solo uso: cualquier otro enlace pendiente deja de servir.
    prisma.passwordResetToken.updateMany({
      where: { userId: activeRow.userId, usedAt: null },
      data: { usedAt: new Date() },
    }),
  ]);

  const revokedSessions = await revokeAllSessionRecords(activeRow.userId);

  await recordAuthAudit({
    actorId: activeRow.userId,
    actorEmail: validation.email,
    action: AUTH_AUDIT_ACTIONS.passwordResetCompleted,
    resourceType: "User",
    resourceId: activeRow.userId,
    metadata: { revokedSessions },
    context,
  });

  logger.info("Contraseña restablecida", {
    userId: activeRow.userId,
    revokedSessions,
  });

  return { ok: true };
}
