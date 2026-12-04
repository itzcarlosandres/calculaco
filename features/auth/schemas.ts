import { z } from "zod";

import { createPasswordPolicySchema } from "@/lib/auth/password-policy";

/**
 * Esquemas Zod compartidos entre formularios (cliente) y Server Actions
 * (servidor). Son puros: no importan Prisma, Next ni el módulo de sesión.
 */

/**
 * Correo: se recorta y normaliza a minúsculas antes de validar el formato.
 * `pipe` garantiza que el formato se evalúe sobre el valor ya normalizado.
 */
export const emailFieldSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email({ error: "Ingresa un correo electrónico válido." }));

export const loginFormSchema = z.object({
  email: emailFieldSchema,
  password: z.string().min(1, "Ingresa tu contraseña."),
});

export type LoginFormValues = z.input<typeof loginFormSchema>;

export const twoFactorFormSchema = z.object({
  code: z
    .string()
    .trim()
    .min(6, "Ingresa el código de verificación.")
    .max(20, "El código es demasiado largo."),
});

export type TwoFactorFormValues = z.input<typeof twoFactorFormSchema>;

export const forgotPasswordFormSchema = z.object({
  email: emailFieldSchema,
});

export type ForgotPasswordFormValues = z.input<typeof forgotPasswordFormSchema>;

/** Esquema del formulario de restablecimiento, atado al correo del token. */
export function createResetPasswordFormSchema(email: string) {
  return z
    .object({
      password: createPasswordPolicySchema(email),
      confirmPassword: z.string().min(1, "Confirma la contraseña."),
    })
    .refine((values) => values.password === values.confirmPassword, {
      error: "Las contraseñas no coinciden.",
      path: ["confirmPassword"],
    });
}

export type ResetPasswordFormValues = {
  password: string;
  confirmPassword: string;
};

/** Convierte un `ZodError` en un mapa `campo → primer mensaje`. */
export function fieldErrorsFrom(error: z.ZodError): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path[0];
    if (typeof key === "string" && !(key in errors)) {
      errors[key] = issue.message;
    }
  }
  return errors;
}
