import { z } from "zod";

import { ROLE_KEYS } from "@/lib/permissions";
import { requiredText } from "@/features/admin/lib/validation";

/** Correo con validación explícita (sin depender de APIs deprecadas de Zod). */
const emailSchema = z
  .string()
  .trim()
  .min(5, "El correo es obligatorio.")
  .max(200, "El correo no puede superar los 200 caracteres.")
  .toLowerCase()
  .refine(
    (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value),
    "Escribe un correo electrónico válido.",
  );

export const createUserSchema = z.object({
  name: requiredText(2, 120, "El nombre"),
  email: emailSchema,
  roles: z
    .array(z.enum(ROLE_KEYS))
    .min(1, "Asigna al menos un rol.")
    .max(ROLE_KEYS.length),
});

export type CreateUserValues = z.infer<typeof createUserSchema>;

export const userRolesSchema = z.object({
  roles: z
    .array(z.enum(ROLE_KEYS))
    .min(1, "El usuario debe tener al menos un rol.")
    .max(ROLE_KEYS.length),
});

export type UserRolesValues = z.infer<typeof userRolesSchema>;

export function emptyCreateUserValues(): CreateUserValues {
  return { name: "", email: "", roles: ["EDITOR"] };
}
