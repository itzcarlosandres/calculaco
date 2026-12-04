import { z } from "zod";

import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from "@/lib/auth/constants";
import { PasswordPolicyError } from "@/lib/auth/errors";

/**
 * Política de contraseñas de CalculaCO (pura, sin Prisma ni Next).
 *
 * Reglas:
 * - Mínimo 12 caracteres y máximo 128.
 * - No puede ser igual al correo electrónico del usuario (sin distinguir
 *   mayúsculas ni espacios).
 * - No puede estar compuesta solo de espacios.
 *
 * Se usa tanto en el cliente (formulario de restablecimiento) como en el
 * servidor (`confirmPasswordReset`), que es la validación que cuenta.
 */

export const PASSWORD_POLICY_DESCRIPTION =
  "Mínimo 12 caracteres y distinta del correo electrónico.";

export type PasswordPolicyEvaluation = {
  ok: boolean;
  issues: string[];
};

/** Evalúa una contraseña contra la política. Devuelve todos los problemas. */
export function evaluatePasswordPolicy(
  password: string,
  email?: string | null,
): PasswordPolicyEvaluation {
  const issues: string[] = [];

  if (password.length < PASSWORD_MIN_LENGTH) {
    issues.push(
      `La contraseña debe tener al menos ${PASSWORD_MIN_LENGTH} caracteres.`,
    );
  }

  if (password.length > PASSWORD_MAX_LENGTH) {
    issues.push(
      `La contraseña no puede superar los ${PASSWORD_MAX_LENGTH} caracteres.`,
    );
  }

  if (password.trim().length === 0) {
    issues.push("La contraseña no puede estar vacía ni contener solo espacios.");
  }

  if (
    email &&
    password.trim().toLowerCase() === email.trim().toLowerCase()
  ) {
    issues.push("La contraseña no puede ser igual al correo electrónico.");
  }

  return { ok: issues.length === 0, issues };
}

/** Lanza `PasswordPolicyError` si la contraseña no cumple la política. */
export function assertPasswordPolicy(
  password: string,
  email?: string | null,
): void {
  const evaluation = evaluatePasswordPolicy(password, email);
  if (!evaluation.ok) {
    throw new PasswordPolicyError(evaluation.issues);
  }
}

/** Esquema Zod de contraseña para formularios y Server Actions. */
export const passwordPolicySchema = z
  .string()
  .min(
    PASSWORD_MIN_LENGTH,
    `La contraseña debe tener al menos ${PASSWORD_MIN_LENGTH} caracteres.`,
  )
  .max(
    PASSWORD_MAX_LENGTH,
    `La contraseña no puede superar los ${PASSWORD_MAX_LENGTH} caracteres.`,
  )
  .refine(
    (value) => value.trim().length > 0,
    "La contraseña no puede estar vacía ni contener solo espacios.",
  );

/** Esquema Zod que además exige que la contraseña sea distinta del correo. */
export function createPasswordPolicySchema(email: string) {
  const normalizedEmail = email.trim().toLowerCase();
  return passwordPolicySchema.refine(
    (value) => value.trim().toLowerCase() !== normalizedEmail,
    "La contraseña no puede ser igual al correo electrónico.",
  );
}
