import type { User } from "next-auth";

import type { LoginFailureReason } from "@/lib/auth/errors";
import {
  createSessionRecord,
  findSessionWithUserByToken,
  markSessionTwoFactorVerified,
  revokeSessionRecord,
} from "@/lib/auth/session-store";
import {
  AUTH_USER_INCLUDE,
  normalizeEmail,
  permissionsOfUser,
  rolesOfUser,
  type AuthDbUser,
} from "@/lib/auth/types";
import { verifyTwoFactorCode } from "@/lib/auth/two-factor";
import { readPendingTwoFactorChallenge } from "@/lib/auth/cookies";
import { AUTH_AUDIT_ACTIONS, recordAuthAudit } from "@/lib/auth/audit";
import {
  getRequestContext,
  type RequestContext,
} from "@/lib/auth/request-context";
import {
  LOGIN_LOCK_MINUTES,
  LOGIN_MAX_FAILURES,
  TWO_FACTOR_CHALLENGE_TTL_MS,
} from "@/lib/auth/constants";
import { prisma } from "@/lib/db";
import { verifyPassword } from "@/lib/crypto";
import { serverEnv } from "@/lib/env";
import { logger } from "@/lib/logger";
import { rateLimit, RATE_LIMITS } from "@/lib/rate-limit";
import type { SessionUser } from "@/types/auth";

/**
 * Verificación de credenciales y ciclo de vida de la sesión.
 *
 * Modelo de seguridad:
 * 1. El formulario de `/login` llama a `startPasswordLogin` (Server Action).
 *    Aquí se aplica el límite de tasa por correo+IP, se compara la contraseña
 *    con bcrypt, se cuentan los fallos y se bloquea la cuenta 15 minutos tras
 *    {@link LOGIN_MAX_FAILURES} intentos.
 * 2. Si el usuario no tiene 2FA, se crea una fila `Session` ya verificada y se
 *    pide a Auth.js el JWT con `signIn("credentials", { challenge })`.
 * 3. Si tiene 2FA, se crea una fila `Session` con `twoFactorVerified = false`
 *    (reto de 10 minutos, transportado en cookie httpOnly cifrada) y el usuario
 *    pasa a `/login/2fa`. La sesión JWT solo se emite tras verificar TOTP o un
 *    código de recuperación (`completeTwoFactorLogin`).
 * 4. `authorize` acepta o bien un reto ya verificado (`challenge`) o bien
 *    correo+contraseña (+TOTP) para clientes de API que no usan las pantallas.
 *
 * El JWT solo contiene el `sessionId`; cada request revalida la fila en
 * `lib/auth/session.ts`, de modo que revocar la fila invalida el token al
 * instante.
 */

const GENERIC_INVALID_MESSAGE = "Correo o contraseña incorrectos.";const RATE_LIMITED_MESSAGE =
  "Demasiados intentos. Espera unos minutos antes de volver a intentarlo.";
const LOCKED_MESSAGE = `La cuenta está bloqueada temporalmente por demasiados intentos fallidos. Vuelve a intentarlo en ${LOGIN_LOCK_MINUTES} minutos.`;
const INACTIVE_MESSAGE =
  "Esta cuenta está suspendida. Contacta a un administrador.";
const INVALID_TWO_FACTOR_MESSAGE =
  "El código de verificación no es válido o ya expiró.";
const EXPIRED_CHALLENGE_MESSAGE =
  "La verificación expiró. Vuelve a ingresar tu correo y contraseña.";

/**
 * Hash bcrypt de una contraseña aleatoria fija.
 *
 * Se usa para igualar el tiempo de respuesta cuando el correo no existe y no
 * filtrar la existencia de cuentas por temporización.
 */
const TIMING_EQUALIZER_HASH =
  "$2b$12$ww9dgfCaEUdoBuw0nfpKBOzPuCv2qqwMR1Jy1rzsM58PkkXQsEUT.";

/** Vida de la sesión efectiva en milisegundos (`AUTH_SESSION_MAX_AGE` en segundos). */
export function sessionMaxAgeMs(): number {
  return serverEnv().AUTH_SESSION_MAX_AGE * 1000;
}

/** Busca un usuario por correo con roles y permisos. */
export async function loadUserByEmail(
  email: string,
): Promise<AuthDbUser | null> {
  return prisma.user.findFirst({
    where: { email: { equals: email, mode: "insensitive" } },
    include: AUTH_USER_INCLUDE,
  });
}

/** Convierte la fila de Prisma al contrato de sesión compartido. */
export function toSessionUser(
  user: AuthDbUser,
  sessionId: string,
): SessionUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    image: user.image,
    roles: rolesOfUser(user),
    permissions: permissionsOfUser(user),
    twoFactorEnabled: user.twoFactorEnabled,
    sessionId,
  };
}

async function recordLoginAttempt(input: {
  email: string;
  success: boolean;
  reason?: string | null;
  context: RequestContext;
}): Promise<void> {
  try {
    await prisma.loginAttempt.create({
      data: {
        email: input.email,
        ipHash: input.context.ipHash,
        success: input.success,
        reason: input.reason ?? null,
      },
    });
  } catch (error) {
    logger.warn("No se pudo registrar el intento de inicio de sesión", {
      error,
    });
  }
}

function isLocked(user: Pick<AuthDbUser, "lockedUntil">): boolean {
  return Boolean(user.lockedUntil && user.lockedUntil.getTime() > Date.now());
}

/**
 * Suma un fallo y bloquea la cuenta al alcanzar el máximo.
 * Devuelve `true` si la cuenta quedó bloqueada.
 */
async function registerFailedLogin(user: AuthDbUser): Promise<boolean> {
  const nextCount = user.failedLoginCount + 1;
  const shouldLock = nextCount >= LOGIN_MAX_FAILURES;

  await prisma.user.update({
    where: { id: user.id },
    data: {
      failedLoginCount: shouldLock ? 0 : nextCount,
      lockedUntil: shouldLock
        ? new Date(Date.now() + LOGIN_LOCK_MINUTES * 60 * 1000)
        : user.lockedUntil,
    },
  });

  if (shouldLock) {
    await recordAuthAudit({
      actorId: user.id,
      actorEmail: user.email,
      action: AUTH_AUDIT_ACTIONS.loginLocked,
      metadata: { failedLoginCount: nextCount },
    });
  }

  return shouldLock;
}

async function finalizeSuccessfulLogin(
  user: AuthDbUser,
  sessionId: string,
  context: RequestContext,
  method: "password" | "two-factor" | "recovery-code",
): Promise<void> {
  await prisma.user.update({
    where: { id: user.id },
    data: {
      failedLoginCount: 0,
      lockedUntil: null,
      lastLoginAt: new Date(),
    },
  });

  await recordLoginAttempt({
    email: user.email,
    success: true,
    context,
  });

  await recordAuthAudit({
    actorId: user.id,
    actorEmail: user.email,
    action: AUTH_AUDIT_ACTIONS.loginSuccess,
    resourceType: "Session",
    resourceId: sessionId,
    metadata: { method },
    context,
  });
}

type PasswordCheckOutcome =
  | { ok: true; user: AuthDbUser; context: RequestContext }
  | {
      ok: false;
      reason: LoginFailureReason;
      message: string;
      retryAfterMs?: number;
    };

/** Verifica correo+contraseña aplicando límite de tasa, bloqueo y conteo de fallos. */
async function checkPassword(
  email: string,
  password: string,
): Promise<PasswordCheckOutcome> {
  const context = await getRequestContext();
  const normalizedEmail = normalizeEmail(email);

  const limit = rateLimit(
    `login:${normalizedEmail}:${context.ipHash ?? "sin-ip"}`,
    RATE_LIMITS.login,
  );

  if (!limit.ok) {
    await recordLoginAttempt({
      email: normalizedEmail,
      success: false,
      reason: "rate-limited",
      context,
    });
    await recordAuthAudit({
      actorEmail: normalizedEmail,
      action: AUTH_AUDIT_ACTIONS.loginRateLimited,
      metadata: { retryAfterMs: limit.retryAfterMs },
      context,
    });
    return {
      ok: false,
      reason: "rate-limited",
      message: RATE_LIMITED_MESSAGE,
      retryAfterMs: limit.retryAfterMs,
    };
  }

  const user = await loadUserByEmail(normalizedEmail);

  if (!user || !user.passwordHash) {
    // Comparación ficticia para no revelar por tiempo si el correo existe.
    await verifyPassword(password, TIMING_EQUALIZER_HASH);
    await recordLoginAttempt({
      email: normalizedEmail,
      success: false,
      reason: "unknown-user",
      context,
    });
    return { ok: false, reason: "invalid-credentials", message: GENERIC_INVALID_MESSAGE };
  }

  if (user.status !== "ACTIVE") {
    await recordLoginAttempt({
      email: user.email,
      success: false,
      reason: "inactive-user",
      context,
    });
    await recordAuthAudit({
      actorId: user.id,
      actorEmail: user.email,
      action: AUTH_AUDIT_ACTIONS.loginFailed,
      metadata: { reason: "inactive-user" },
      context,
    });
    return { ok: false, reason: "inactive-user", message: INACTIVE_MESSAGE };
  }

  if (isLocked(user)) {
    await recordLoginAttempt({
      email: user.email,
      success: false,
      reason: "locked",
      context,
    });
    return {
      ok: false,
      reason: "locked",
      message: LOCKED_MESSAGE,
      retryAfterMs: Math.max(
        0,
        (user.lockedUntil?.getTime() ?? 0) - Date.now(),
      ),
    };
  }

  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) {
    const locked = await registerFailedLogin(user);
    await recordLoginAttempt({
      email: user.email,
      success: false,
      reason: "invalid-credentials",
      context,
    });
    await recordAuthAudit({
      actorId: user.id,
      actorEmail: user.email,
      action: AUTH_AUDIT_ACTIONS.loginFailed,
      metadata: {
        reason: "invalid-credentials",
        failedLoginCount: user.failedLoginCount + 1,
        locked,
      },
      context,
    });
    return {
      ok: false,
      reason: "invalid-credentials",
      message: locked ? LOCKED_MESSAGE : GENERIC_INVALID_MESSAGE,
    };
  }

  return { ok: true, user, context };
}

export type PasswordLoginResult =
  | {
      status: "authenticated";
      /** Reto de sesión ya verificado para `signIn("credentials", { challenge })`. */
      sessionToken: string;
      user: SessionUser;
    }
  | {
      status: "two-factor";
      /** Reto pendiente; la acción lo guarda en cookie httpOnly cifrada. */
      sessionToken: string;
    }
  | {
      status: "invalid";
      reason: LoginFailureReason;
      message: string;
      retryAfterMs?: number;
    };

/**
 * Primer paso del inicio de sesión desde el formulario.
 * No emite JWT: crea la fila `Session` adecuada y devuelve el reto.
 */
export async function startPasswordLogin(input: {
  email: string;
  password: string;
}): Promise<PasswordLoginResult> {
  const outcome = await checkPassword(input.email, input.password);

  if (!outcome.ok) {
    return {
      status: "invalid",
      reason: outcome.reason,
      message: outcome.message,
      retryAfterMs: outcome.retryAfterMs,
    };
  }

  const { user, context } = outcome;

  if (user.twoFactorEnabled) {
    const challenge = await createSessionRecord({
      userId: user.id,
      ttlMs: TWO_FACTOR_CHALLENGE_TTL_MS,
      twoFactorVerified: false,
      ipHash: context.ipHash,
      userAgent: context.userAgent,
    });

    await recordLoginAttempt({
      email: user.email,
      success: false,
      reason: "two-factor-required",
      context,
    });
    await recordAuthAudit({
      actorId: user.id,
      actorEmail: user.email,
      action: AUTH_AUDIT_ACTIONS.loginTwoFactorRequired,
      resourceType: "Session",
      resourceId: challenge.id,
      context,
    });

    return { status: "two-factor", sessionToken: challenge.sessionToken };
  }

  const session = await createSessionRecord({
    userId: user.id,
    ttlMs: sessionMaxAgeMs(),
    twoFactorVerified: true,
    ipHash: context.ipHash,
    userAgent: context.userAgent,
  });

  await finalizeSuccessfulLogin(user, session.id, context, "password");

  return {
    status: "authenticated",
    sessionToken: session.sessionToken,
    user: toSessionUser(user, session.id),
  };
}

export type TwoFactorLoginResult =
  | {
      ok: true;
      sessionToken: string;
      user: SessionUser;
      next: string;
    }
  | { ok: false; reason: LoginFailureReason; message: string };

/**
 * Segundo paso: valida el código TOTP o de recuperación del reto pendiente,
 * marca la sesión como verificada y devuelve el token para `signIn`.
 */
export async function completeTwoFactorLogin(input: {
  code: string;
}): Promise<TwoFactorLoginResult> {
  const pending = await readPendingTwoFactorChallenge();
  if (!pending) {
    return {
      ok: false,
      reason: "invalid-two-factor",
      message: EXPIRED_CHALLENGE_MESSAGE,
    };
  }

  const row = await findSessionWithUserByToken(pending.sessionToken);
  if (
    !row ||
    row.revokedAt ||
    row.twoFactorVerified ||
    row.expires.getTime() <= Date.now()
  ) {
    return {
      ok: false,
      reason: "invalid-two-factor",
      message: EXPIRED_CHALLENGE_MESSAGE,
    };
  }

  const context = await getRequestContext();
  const user = row.user;

  const limit = rateLimit(
    `2fa:${user.id}:${context.ipHash ?? "sin-ip"}`,
    RATE_LIMITS.twoFactor,
  );
  if (!limit.ok) {
    await recordLoginAttempt({
      email: user.email,
      success: false,
      reason: "rate-limited",
      context,
    });
    return {
      ok: false,
      reason: "rate-limited",
      message: RATE_LIMITED_MESSAGE,
    };
  }

  if (isLocked(user)) {
    await revokeSessionRecord(row.id);
    return { ok: false, reason: "locked", message: LOCKED_MESSAGE };
  }

  const verification = await verifyTwoFactorCode(user, input.code);
  if (!verification.ok) {
    const locked = await registerFailedLogin(user);
    await recordLoginAttempt({
      email: user.email,
      success: false,
      reason: "invalid-two-factor",
      context,
    });
    await recordAuthAudit({
      actorId: user.id,
      actorEmail: user.email,
      action: AUTH_AUDIT_ACTIONS.twoFactorFailed,
      metadata: { reason: verification.reason, locked },
      context,
    });
    if (locked) await revokeSessionRecord(row.id);
    return {
      ok: false,
      reason: "invalid-two-factor",
      message: locked ? LOCKED_MESSAGE : INVALID_TWO_FACTOR_MESSAGE,
    };
  }

  await markSessionTwoFactorVerified(row.id, sessionMaxAgeMs());
  await finalizeSuccessfulLogin(
    user,
    row.id,
    context,
    verification.method === "recovery" ? "recovery-code" : "two-factor",
  );

  return {
    ok: true,
    sessionToken: row.sessionToken,
    user: toSessionUser(user, row.id),
    next: pending.next,
  };
}

/**
 * Autorización completa para clientes de API que envían correo+contraseña
 * directamente a `/api/auth/callback/credentials`.
 * La UI usa `startPasswordLogin` + `completeTwoFactorLogin`.
 */
async function authorizeWithPassword(
  credentials: Partial<Record<string, unknown>>,
): Promise<User | null> {
  const email = normalizeEmail(credentials.email);
  const password =
    typeof credentials.password === "string" ? credentials.password : "";

  if (!email || !password) return null;

  const outcome = await checkPassword(email, password);
  if (!outcome.ok) return null;

  const { user, context } = outcome;

  if (user.twoFactorEnabled) {
    const code =
      typeof credentials.totp === "string"
        ? credentials.totp
        : typeof credentials.recoveryCode === "string"
          ? credentials.recoveryCode
          : "";

    if (!code) {
      return null;
    }

    const verification = await verifyTwoFactorCode(user, code);
    if (!verification.ok) {
      const locked = await registerFailedLogin(user);
      await recordLoginAttempt({
        email: user.email,
        success: false,
        reason: "invalid-two-factor",
        context,
      });
      if (locked) {
        await recordAuthAudit({
          actorId: user.id,
          actorEmail: user.email,
          action: AUTH_AUDIT_ACTIONS.loginLocked,
          context,
        });
      }
      return null;
    }
  }

  const session = await createSessionRecord({
    userId: user.id,
    ttlMs: sessionMaxAgeMs(),
    twoFactorVerified: true,
    ipHash: context.ipHash,
    userAgent: context.userAgent,
  });

  await finalizeSuccessfulLogin(user, session.id, context, "password");

  return toSessionUser(user, session.id);
}

/** Autoriza un reto de sesión ya emitido por `startPasswordLogin`/`completeTwoFactorLogin`. */
async function authorizeChallenge(challenge: string): Promise<User | null> {
  // Tope de intentos por reto: un token es de 256 bits, pero conviene acotar.
  const limit = rateLimit(`challenge:${challenge.slice(0, 24)}`, {
    limit: 10,
    windowMs: 60 * 1000,
  });
  if (!limit.ok) return null;

  const row = await findSessionWithUserByToken(challenge);
  if (
    !row ||
    row.revokedAt ||
    !row.twoFactorVerified ||
    row.expires.getTime() <= Date.now()
  ) {
    return null;
  }

  if (row.user.status !== "ACTIVE") return null;

  try {
    await prisma.session.update({
      where: { id: row.id },
      data: { lastSeenAt: new Date() },
    });
  } catch (error) {
    logger.warn("No se pudo actualizar lastSeenAt de la sesión", { error });
  }

  return toSessionUser(row.user, row.id);
}

/**
 * `authorize` del proveedor Credentials de Auth.js.
 *
 * Acepta `{ challenge }` (flujo de las pantallas) o
 * `{ email, password, totp?, recoveryCode? }` (clientes de API).
 */
export async function authorizeCredentials(
  credentials: Partial<Record<string, unknown>>,
): Promise<User | null> {
  const challenge =
    typeof credentials.challenge === "string" ? credentials.challenge : "";

  if (challenge) return authorizeChallenge(challenge);

  return authorizeWithPassword(credentials);
}
