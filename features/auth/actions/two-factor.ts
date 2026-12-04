"use server";

import { AuthError } from "next-auth";

import { signIn } from "@/auth";
import { AuthorizationError, TwoFactorError } from "@/lib/auth/errors";
import {
  clearPendingTwoFactorChallenge,
  readPendingTwoFactorChallenge,
} from "@/lib/auth/cookies";
import { completeTwoFactorLogin } from "@/lib/auth/credentials";
import { assertUser } from "@/lib/auth/session";
import {
  AUTH_AUDIT_ACTIONS,
  recordAuthAudit,
} from "@/lib/auth/audit";
import {
  beginTwoFactorEnrollment,
  confirmTwoFactorEnrollment,
  disableTwoFactor,
  regenerateRecoveryCodes,
} from "@/lib/auth/two-factor";
import {
  fieldErrorsFrom,
  twoFactorFormSchema,
} from "@/features/auth/schemas";
import type {
  RecoveryCodesActionResult,
  SimpleActionResult,
  TwoFactorEnrollmentConfirmResult,
  TwoFactorEnrollmentStartResult,
  TwoFactorVerifyActionResult,
} from "@/features/auth/types";

/**
 * Server Actions del segundo factor.
 *
 * - `verifyTwoFactorAction`: completa el inicio de sesión en dos pasos.
 * - `begin/confirm/disable/regenerate`: enrolamiento y mantenimiento (los
 *   consume el panel administrativo; el QR se genera aquí, en el servidor).
 */

function isAuthJsErrorUrl(value: unknown): boolean {
  return typeof value === "string" && value.includes("error=");
}

function messageForError(error: unknown): string {
  if (error instanceof TwoFactorError) return error.message;
  if (error instanceof AuthorizationError) {
    return error.code === "unauthenticated"
      ? "Tu sesión expiró. Vuelve a iniciar sesión."
      : "No tienes permiso para esta operación.";
  }
  return "Ocurrió un error inesperado. Inténtalo de nuevo.";
}

export async function verifyTwoFactorAction(input: {
  code: string;
}): Promise<TwoFactorVerifyActionResult> {
  const parsed = twoFactorFormSchema.safeParse(input);
  if (!parsed.success) {
    return {
      status: "error",
      message: "Revisa el código de verificación.",
      fieldErrors: fieldErrorsFrom(parsed.error),
    };
  }

  const pending = await readPendingTwoFactorChallenge();
  if (!pending) {
    await clearPendingTwoFactorChallenge();
    return {
      status: "error",
      message:
        "La verificación expiró. Vuelve a ingresar tu correo y contraseña.",
    };
  }

  const result = await completeTwoFactorLogin({ code: parsed.data.code });
  if (!result.ok) {
    return { status: "error", message: result.message };
  }

  await clearPendingTwoFactorChallenge();

  try {
    const signInResult: unknown = await signIn("credentials", {
      challenge: result.sessionToken,
      redirect: false,
    });
    if (isAuthJsErrorUrl(signInResult)) {
      return {
        status: "error",
        message: "No fue posible iniciar sesión. Inténtalo de nuevo.",
      };
    }
  } catch (error) {
    if (error instanceof AuthError) {
      return {
        status: "error",
        message: "No fue posible iniciar sesión. Inténtalo de nuevo.",
      };
    }
    throw error;
  }

  return { status: "ok", redirectTo: result.next };
}

/** Genera el secreto y el QR del enrolamiento (se muestra una sola vez). */
export async function beginTwoFactorEnrollmentAction(): Promise<TwoFactorEnrollmentStartResult> {
  try {
    const user = await assertUser();
    const enrollment = await beginTwoFactorEnrollment(user.id);

    await recordAuthAudit({
      actorId: user.id,
      actorEmail: user.email,
      action: AUTH_AUDIT_ACTIONS.twoFactorEnrollmentStarted,
      metadata: { issuer: "CalculaCO" },
    });

    return { ok: true, ...enrollment };
  } catch (error) {
    return { ok: false, message: messageForError(error) };
  }
}

/** Confirma el enrolamiento con un código TOTP y devuelve los códigos de recuperación. */
export async function confirmTwoFactorEnrollmentAction(input: {
  code: string;
}): Promise<TwoFactorEnrollmentConfirmResult> {
  try {
    const user = await assertUser();
    const { recoveryCodes } = await confirmTwoFactorEnrollment(
      user.id,
      input.code,
    );

    await recordAuthAudit({
      actorId: user.id,
      actorEmail: user.email,
      action: AUTH_AUDIT_ACTIONS.twoFactorEnabled,
      metadata: { recoveryCodesGenerated: recoveryCodes.length },
    });

    return { ok: true, recoveryCodes };
  } catch (error) {
    return { ok: false, message: messageForError(error) };
  }
}

/** Desactiva el segundo factor exigiendo contraseña y código vigente. */
export async function disableTwoFactorAction(input: {
  password: string;
  code: string;
}): Promise<SimpleActionResult> {
  try {
    const user = await assertUser();
    await disableTwoFactor(user.id, {
      password: input.password,
      code: input.code,
    });

    await recordAuthAudit({
      actorId: user.id,
      actorEmail: user.email,
      action: AUTH_AUDIT_ACTIONS.twoFactorDisabled,
    });

    return { ok: true };
  } catch (error) {
    return { ok: false, message: messageForError(error) };
  }
}

/** Regenera los códigos de recuperación (invalida los anteriores). */
export async function regenerateRecoveryCodesAction(input: {
  code: string;
}): Promise<RecoveryCodesActionResult> {
  try {
    const user = await assertUser();
    const { recoveryCodes } = await regenerateRecoveryCodes(
      user.id,
      input.code,
    );

    await recordAuthAudit({
      actorId: user.id,
      actorEmail: user.email,
      action: AUTH_AUDIT_ACTIONS.recoveryCodesRegenerated,
      metadata: { recoveryCodesGenerated: recoveryCodes.length },
    });

    return { ok: true, recoveryCodes };
  } catch (error) {
    return { ok: false, message: messageForError(error) };
  }
}
