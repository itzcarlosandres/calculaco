"use server";

import {
  confirmPasswordReset,
  requestPasswordReset,
} from "@/lib/auth/password-reset";
import {
  fieldErrorsFrom,
  forgotPasswordFormSchema,
} from "@/features/auth/schemas";
import type {
  ForgotPasswordActionResult,
  ResetPasswordActionResult,
} from "@/features/auth/types";

/**
 * Server Actions de recuperación de contraseña.
 *
 * `requestPasswordResetAction` responde siempre con el mismo mensaje (no revela
 * si el correo existe). `resetPasswordAction` valida el token de un solo uso en
 * el servidor, aplica la política de contraseñas y revoca las sesiones activas.
 */

export async function requestPasswordResetAction(input: {
  email: string;
}): Promise<ForgotPasswordActionResult> {
  const parsed = forgotPasswordFormSchema.safeParse(input);
  if (!parsed.success) {
    return {
      status: "error",
      message: "Ingresa un correo electrónico válido.",
      fieldErrors: fieldErrorsFrom(parsed.error),
    };
  }

  // Sin enumeración: misma respuesta exista o no la cuenta.
  await requestPasswordReset(parsed.data.email);
  return { status: "ok" };
}

export async function resetPasswordAction(input: {
  token: string;
  password: string;
  confirmPassword: string;
}): Promise<ResetPasswordActionResult> {
  const token = input.token.trim();
  if (!token) {
    return {
      status: "error",
      message: "El enlace no es válido. Solicita uno nuevo.",
    };
  }

  if (input.password !== input.confirmPassword) {
    return { status: "error", message: "Las contraseñas no coinciden." };
  }

  const result = await confirmPasswordReset(token, input.password);
  if (!result.ok) {
    return {
      status: "error",
      message: result.message,
      issues: result.issues,
    };
  }

  return { status: "ok" };
}
