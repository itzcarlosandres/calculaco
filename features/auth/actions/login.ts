"use server";

import { AuthError } from "next-auth";

import { signIn } from "@/auth";
import { startPasswordLogin } from "@/lib/auth/credentials";
import { setPendingTwoFactorChallenge } from "@/lib/auth/cookies";
import { safeNextPath } from "@/lib/auth/redirects";
import {
  fieldErrorsFrom,
  loginFormSchema,
} from "@/features/auth/schemas";
import type { LoginActionResult } from "@/features/auth/types";

/**
 * Server Action del formulario de `/login`.
 *
 * Paso 1 de 2 cuando la cuenta tiene segundo factor: valida correo+contraseña,
 * conserva el reto en una cookie httpOnly cifrada y envía al usuario a
 * `/login/2fa`. Sin 2FA, crea la sesión y pide el JWT a Auth.js.
 */

function isAuthJsErrorUrl(value: unknown): boolean {
  return typeof value === "string" && value.includes("error=");
}

export async function loginAction(input: {
  email: string;
  password: string;
  next?: string;
}): Promise<LoginActionResult> {
  const parsed = loginFormSchema.safeParse(input);
  if (!parsed.success) {
    return {
      status: "error",
      message: "Revisa los datos del formulario.",
      fieldErrors: fieldErrorsFrom(parsed.error),
    };
  }

  const nextPath = safeNextPath(input.next);

  const result = await startPasswordLogin({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (result.status === "invalid") {
    return { status: "error", message: result.message };
  }

  if (result.status === "two-factor") {
    await setPendingTwoFactorChallenge(result.sessionToken, nextPath);
    return { status: "two-factor" };
  }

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

  return { status: "ok", redirectTo: nextPath };
}
