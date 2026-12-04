"use server";

import { auth, signOut } from "@/auth";
import {
  AUTH_AUDIT_ACTIONS,
  recordAuthAudit,
} from "@/lib/auth/audit";
import { sessionIdFromSession } from "@/lib/auth/session";
import { revokeSession } from "@/services/auth/sessions";

/**
 * Cierre de sesión.
 *
 * Revoca la fila `Session` (el JWT deja de ser válido en el acto) y delega en
 * Auth.js para borrar la cookie de sesión. Se usa como `action` de un
 * `<form>`, por lo que el `redirect` final lo maneja Next.js.
 */
export async function logoutAction(): Promise<void> {
  const session = await auth();
  const sessionId = sessionIdFromSession(session);

  if (sessionId) {
    await revokeSession(sessionId);
    await recordAuthAudit({
      actorId: session?.user?.id ?? null,
      actorEmail: session?.user?.email ?? null,
      action: AUTH_AUDIT_ACTIONS.logout,
      resourceType: "Session",
      resourceId: sessionId,
    });
  }

  await signOut({ redirectTo: "/login" });
}
