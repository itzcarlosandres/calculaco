import { prisma } from "@/lib/db";
import { randomToken } from "@/lib/crypto";
import type { AuthDbUser } from "@/lib/auth/types";
import { AUTH_USER_INCLUDE } from "@/lib/auth/types";

/**
 * Persistencia de las sesiones activas (`Session`).
 *
 * Auth.js usa un JWT firmado como sesión efectiva; esta tabla registra cada
 * inicio de sesión para poder revocarlo (logout, restablecimiento de
 * contraseña, bloqueo por intentos fallidos) y para auditoría. La comprobación
 * fuerte (fila existente, no revocada, no expirada) la hace
 * `lib/auth/session.ts` en cada request.
 */

export type SessionRecord = {
  id: string;
  sessionToken: string;
  userId: string;
  expires: Date;
  createdAt: Date;
  lastSeenAt: Date | null;
  revokedAt: Date | null;
  twoFactorVerified: boolean;
  ipHash: string | null;
  userAgent: string | null;
};

export type SessionWithUser = SessionRecord & { user: AuthDbUser };

const SESSION_RECORD_SELECT = {
  id: true,
  sessionToken: true,
  userId: true,
  expires: true,
  createdAt: true,
  lastSeenAt: true,
  revokedAt: true,
  twoFactorVerified: true,
  ipHash: true,
  userAgent: true,
} as const;

export type CreateSessionInput = {
  userId: string;
  /** Vida útil en milisegundos. Los retos de 2FA usan una vida corta. */
  ttlMs: number;
  twoFactorVerified: boolean;
  ipHash?: string | null;
  userAgent?: string | null;
};

/** Crea una sesión (o un reto de segundo factor) en la base de datos. */
export async function createSessionRecord(
  input: CreateSessionInput,
): Promise<SessionRecord> {
  const sessionToken = randomToken(32);
  const expires = new Date(Date.now() + input.ttlMs);
  const row = await prisma.session.create({
    data: {
      sessionToken,
      userId: input.userId,
      expires,
      twoFactorVerified: input.twoFactorVerified,
      ipHash: input.ipHash ?? null,
      userAgent: input.userAgent?.slice(0, 512) ?? null,
      lastSeenAt: new Date(),
    },
    select: SESSION_RECORD_SELECT,
  });
  return row;
}

/** Busca una sesión por su token y trae el usuario con roles y permisos. */
export async function findSessionWithUserByToken(
  sessionToken: string,
): Promise<SessionWithUser | null> {
  if (!sessionToken) return null;
  return prisma.session.findUnique({
    where: { sessionToken },
    select: {
      ...SESSION_RECORD_SELECT,
      user: { include: AUTH_USER_INCLUDE },
    },
  });
}

/** Sesión por identificador (validación de la sesión JWT en cada request). */
export async function findSessionById(
  sessionId: string,
): Promise<SessionRecord | null> {
  if (!sessionId) return null;
  return prisma.session.findUnique({
    where: { id: sessionId },
    select: SESSION_RECORD_SELECT,
  });
}

/** Marca la sesión como verificada con segundo factor y extiende su vigencia. */
export async function markSessionTwoFactorVerified(
  sessionId: string,
  ttlMs: number,
): Promise<void> {
  await prisma.session.update({
    where: { id: sessionId },
    data: {
      twoFactorVerified: true,
      expires: new Date(Date.now() + ttlMs),
      lastSeenAt: new Date(),
    },
  });
}

/** Actualiza `lastSeenAt` (se llama con moderación para no escribir en cada request). */
export async function touchSessionRecord(sessionId: string): Promise<void> {
  await prisma.session.update({
    where: { id: sessionId },
    data: { lastSeenAt: new Date() },
  });
}

/** Revoca una sesión. Devuelve `true` si existía y no estaba revocada. */
export async function revokeSessionRecord(sessionId: string): Promise<boolean> {
  const { count } = await prisma.session.updateMany({
    where: { id: sessionId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  return count > 0;
}

/**
 * Revoca todas las sesiones de un usuario (opcionalmente conservando la actual).
 * Devuelve cuántas sesiones se revocaron.
 */
export async function revokeAllSessionRecords(
  userId: string,
  options: { exceptSessionId?: string } = {},
): Promise<number> {
  const { count } = await prisma.session.updateMany({
    where: {
      userId,
      revokedAt: null,
      ...(options.exceptSessionId
        ? { id: { not: options.exceptSessionId } }
        : {}),
    },
    data: { revokedAt: new Date() },
  });
  return count;
}

/** Sesiones activas de un usuario (no revocadas y sin expirar). */
export async function listActiveSessionRecords(
  userId: string,
): Promise<SessionRecord[]> {
  return prisma.session.findMany({
    where: {
      userId,
      revokedAt: null,
      expires: { gt: new Date() },
    },
    select: SESSION_RECORD_SELECT,
    orderBy: { createdAt: "desc" },
  });
}
