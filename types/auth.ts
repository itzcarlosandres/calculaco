import type { PermissionKey, RoleKey } from "@/lib/permissions";

/**
 * Contrato de sesión compartido entre el módulo de autenticación, el panel
 * administrativo y los servicios.
 *
 * La implementación vive en `lib/auth/session.ts` y expone:
 * - `auth()`: sesión de Auth.js (o `null`).
 * - `getSessionUser()`: usuario con roles y permisos efectivos, o `null`.
 * - `requireUser()`: lanza/redirige si no hay sesión.
 * - `requirePermission(key)`: lanza/redirige si el usuario no tiene el permiso.
 */

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  image: string | null;
  roles: RoleKey[];
  permissions: PermissionKey[];
  twoFactorEnabled: boolean;
  sessionId: string;
};

export type AdminGuardResult =
  | { ok: true; user: SessionUser }
  | { ok: false; reason: "unauthenticated" | "forbidden" | "two-factor-required" };
