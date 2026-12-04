import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { FORBIDDEN_PATH } from "@/lib/auth/constants";
import { loginUrlFor } from "@/lib/auth/redirects";
import { forbidden, getSessionUser } from "@/lib/auth/session";
import { hasPermission, type PermissionKey } from "@/lib/permissions";
import type { SessionUser } from "@/types/auth";

/**
 * Guard de páginas del panel.
 *
 * El layout de `/admin` ya exige sesión y `dashboard.view`; cada página exige
 * además el permiso de su sección. Si falta, redirige a la pantalla 403 amable
 * (`/admin/sin-permiso`), que no vuelve a comprobar permisos para evitar bucles.
 */
export async function requireAdminPermission(
  permission: PermissionKey,
): Promise<SessionUser> {
  const user = await getSessionUser();

  if (!user) {
    const headerList = await headers();
    redirect(loginUrlFor(headerList.get("x-pathname") ?? "/admin"));
  }

  if (!hasPermission(user.permissions, permission)) {
    // `forbidden()` es async y lanza el redirect al ser awaited. Sin `await`,
    // la promesa queda rechazada y la página se renderiza igualmente: el rol
    // sin permiso accedería a la sección por URL directa.
    await forbidden(permission);
  }

  return user;
}

/** `true` si el usuario tiene alguno de los permisos indicados. */
export function userCan(
  user: SessionUser,
  ...permissions: PermissionKey[]
): boolean {
  return permissions.some((permission) => hasPermission(user.permissions, permission));
}

export { FORBIDDEN_PATH };
