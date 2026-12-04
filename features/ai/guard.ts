import { AuthorizationError } from "@/lib/auth/errors";
import { assertPermission } from "@/lib/auth/session";
import type { PermissionKey } from "@/lib/permissions";
import type { SessionUser } from "@/types/auth";

/**
 * Autorización de las Server Actions de IA.
 *
 * Las acciones son alcanzables por POST directo: la comprobación de permiso se
 * hace **siempre** en el servidor, aunque la UI oculte el botón.
 */

export type AiAuthorization =
  | { ok: true; user: SessionUser }
  | { ok: false; message: string };

export async function authorizeAi(key: PermissionKey): Promise<AiAuthorization> {
  try {
    const user = await assertPermission(key);
    return { ok: true, user };
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return { ok: false, message: error.message };
    }
    throw error;
  }
}
