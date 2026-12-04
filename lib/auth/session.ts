import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { Session } from "next-auth";

import { auth } from "@/auth";
import {
  ADMIN_ROOT,
  FORBIDDEN_PATH,
  LOGIN_PATH,
} from "@/lib/auth/constants";
import { AuthorizationError } from "@/lib/auth/errors";
import { safeNextPath } from "@/lib/auth/redirects";
import { findSessionById } from "@/lib/auth/session-store";
import { AUTH_USER_INCLUDE, permissionsOfUser, rolesOfUser } from "@/lib/auth/types";
import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import { hasPermission, type PermissionKey } from "@/lib/permissions";
import type { SessionUser } from "@/types/auth";

/**
 * API pública de sesión para páginas, layouts y Server Actions.
 *
 * Contrato (ver `types/auth.ts`):
 * - `getSessionUser()`: usuario con roles/permisos o `null`. Valida la fila
 *   `Session` (existe, no revocada, no expirada, segundo factor verificado) y
 *   que la cuenta siga `ACTIVE`. Memoizada por request con `React.cache`.
 * - `requireUser()`: redirige a `/login?next=...` si no hay sesión.
 * - `requirePermission(key)`: redirige a `/login` o a `/admin/sin-permiso`.
 * - `assertPermission(key)`: para Server Actions; lanza `AuthorizationError`.
 * - `unauthorized()`: helper de redirección para rutas de servidor.
 *
 * Reexporta los tipos de `@/types/auth` para que los consumidores no tengan que
 * conocer la ubicación del contrato.
 */

export type { SessionUser, AdminGuardResult } from "@/types/auth";

/** Cada cuánto se actualiza `Session.lastSeenAt` (evita escrituras por request). */
const LAST_SEEN_THROTTLE_MS = 5 * 60 * 1000;

type SessionWithCustomClaims = Session & {
  sessionId?: string;
  user?: Session["user"] & { sessionId?: string };
};

/** Extrae el `sessionId` que el callback `jwt`/`session` de Auth.js añade. */
export function sessionIdFromSession(
  session: Session | null,
): string | null {
  if (!session) return null;
  const custom = session as SessionWithCustomClaims;
  const fromRoot = custom.sessionId;
  if (typeof fromRoot === "string" && fromRoot.length > 0) return fromRoot;
  const fromUser = custom.user?.sessionId;
  if (typeof fromUser === "string" && fromUser.length > 0) return fromUser;
  return null;
}

/** Ruta actual según la cabecera `x-pathname` que fija `proxy.ts`. */
async function currentPathname(): Promise<string> {
  try {
    const headerList = await headers();
    return safeNextPath(headerList.get("x-pathname") ?? ADMIN_ROOT);
  } catch {
    return ADMIN_ROOT;
  }
}

function loginRedirectTarget(nextPath: string): string {
  return `${LOGIN_PATH}?next=${encodeURIComponent(safeNextPath(nextPath))}`;
}

/**
 * Usuario autenticado de la petición actual, o `null`.
 *
 * La comprobación es contra la base de datos en cada request: revocar la fila
 * `Session` invalida el JWT de inmediato, aunque la cookie siga presente.
 */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const session = await auth();
  const sessionId = sessionIdFromSession(session);
  if (!sessionId) return null;

  const sessionRow = await findSessionById(sessionId);
  if (
    !sessionRow ||
    sessionRow.revokedAt ||
    !sessionRow.twoFactorVerified ||
    sessionRow.expires.getTime() <= Date.now()
  ) {
    return null;
  }

  const user = await prisma.user.findUnique({
    where: { id: sessionRow.userId },
    include: AUTH_USER_INCLUDE,
  });

  if (!user || user.status !== "ACTIVE") return null;

  // Defensa en profundidad: el `sub` del JWT debe ser el dueño de la fila.
  const tokenUserId = session?.user?.id;
  if (tokenUserId && tokenUserId !== user.id) {
    logger.warn("JWT con sessionId de otro usuario", {
      sessionId,
    });
    return null;
  }

  const lastSeen = sessionRow.lastSeenAt?.getTime() ?? 0;
  if (Date.now() - lastSeen > LAST_SEEN_THROTTLE_MS) {
    void prisma.session
      .update({
        where: { id: sessionRow.id },
        data: { lastSeenAt: new Date() },
      })
      .catch((error: unknown) => {
        logger.debug("No se pudo actualizar lastSeenAt", { error });
      });
  }

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    image: user.image,
    roles: rolesOfUser(user),
    permissions: permissionsOfUser(user),
    twoFactorEnabled: user.twoFactorEnabled,
    sessionId: sessionRow.id,
  };
});

/** `true` si hay una sesión válida en la petición actual. */
export async function isAuthenticated(): Promise<boolean> {
  return (await getSessionUser()) !== null;
}

/**
 * Exige sesión para una página o layout. Si no hay, redirige a
 * `LOGIN_PATH?next=<ruta>` (la ruta se toma de `x-pathname` si no se indica).
 */
export async function requireUser(nextPath?: string): Promise<SessionUser> {
  const user = await getSessionUser();
  if (user) return user;

  const target = nextPath ?? (await currentPathname());
  redirect(loginRedirectTarget(target));
}

/**
 * Exige sesión y un permiso concreto para una página o layout.
 *
 * Devuelve el usuario si tiene el permiso y `null` en cualquier otro caso (sin
 * sesión o sin permiso). NO redirige: el layout del panel decide si manda a
 * `/login` o a la pantalla de acceso denegado. Motivo: redirigir a
 * `/admin/sin-permiso` desde la capa de auth obligaría a que esa página exista
 * antes de que el workstream de administración la cree; el `proxy.ts` ya
 * redirige de forma optimista a `/login?next=...` cuando falta la cookie.
 *
 * Para Server Actions usa `assertPermission`, que lanza un error tipado.
 */
export async function requirePermission(
  key: PermissionKey,
): Promise<SessionUser | null> {
  const user = await getSessionUser();
  if (!user) return null;

  if (!hasPermission(user.permissions, key)) {
    logger.debug("Permiso insuficiente", {
      userId: user.id,
      permission: key,
    });
    return null;
  }

  return user;
}

/**
 * Versión para Server Actions: en lugar de redirigir, lanza un error tipado que
 * la acción puede mapear a un resultado serializable.
 *
 * @throws AuthorizationError con `code` `"unauthenticated"` o `"forbidden"`.
 */
export async function assertPermission(
  key: PermissionKey,
): Promise<SessionUser> {
  const user = await getSessionUser();

  if (!user) {
    throw new AuthorizationError(
      "unauthenticated",
      "Debes iniciar sesión para realizar esta acción.",
    );
  }

  if (!hasPermission(user.permissions, key)) {
    throw new AuthorizationError(
      "forbidden",
      "No tienes permiso para realizar esta acción.",
      { permission: key },
    );
  }

  return user;
}

/** Alias explícito de `assertPermission` para acciones que exigen solo sesión. */
export async function assertUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) {
    throw new AuthorizationError(
      "unauthenticated",
      "Debes iniciar sesión para realizar esta acción.",
    );
  }
  return user;
}

/**
 * Redirige a la pantalla de inicio de sesión preservando el destino.
 * Para páginas, layouts y acciones que no necesitan distinguir el motivo.
 */
export async function unauthorized(nextPath?: string): Promise<never> {
  const target = nextPath ?? (await currentPathname());
  redirect(loginRedirectTarget(target));
}

/** Redirige a la pantalla de "sin permiso" (usada por layouts del panel). */
export async function forbidden(permission?: PermissionKey): Promise<never> {
  const query = permission ? `?permiso=${encodeURIComponent(permission)}` : "";
  redirect(`${FORBIDDEN_PATH}${query}`);
}
