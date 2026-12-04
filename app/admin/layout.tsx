import type { Metadata } from "next";
import type { ReactNode } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { AdminShell } from "@/features/admin/components/admin-shell";
import { ADMIN_ROOT, FORBIDDEN_PATH } from "@/lib/auth/constants";
import { loginUrlFor } from "@/lib/auth/redirects";
import { getSessionUser } from "@/lib/auth/session";
import { hasPermission } from "@/lib/permissions";

/**
 * Layout del panel administrativo.
 *
 * 1. Resuelve el usuario real contra la base de datos (`getSessionUser`), no
 *    contra el JWT: una sesión revocada deja de servir de inmediato.
 * 2. Sin sesión → `/login?next=<ruta>`.
 * 3. Con sesión pero sin `dashboard.view` → `/admin/sin-permiso` (403 amable).
 *    La propia página de acceso denegado se renderiza sin shell para evitar un
 *    bucle de redirecciones.
 * 4. Con permiso → shell SaaS con sidebar, topbar, migas y contenido.
 *
 * El panel es siempre dinámico (sesión + datos frescos); no se cachea.
 */

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: {
    default: "Panel administrativo",
    template: "%s · Panel CalculaCO",
  },
  description: "Panel de administración de CalculaCO.",
  robots: { index: false, follow: false },
};

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const headerList = await headers();
  const pathname = headerList.get("x-pathname") ?? ADMIN_ROOT;

  const user = await getSessionUser();
  if (!user) {
    redirect(loginUrlFor(pathname));
  }

  // La página 403 no exige `dashboard.view` (si lo exigiera, un usuario sin ese
  // permiso no podría verla) y se muestra sin sidebar.
  if (pathname.startsWith(FORBIDDEN_PATH)) {
    return <>{children}</>;
  }

  if (!hasPermission(user.permissions, "dashboard.view")) {
    redirect(`${FORBIDDEN_PATH}?permiso=dashboard.view`);
  }

  return (
    <AdminShell
      user={{
        name: user.name,
        email: user.email,
        image: user.image,
        roles: user.roles,
      }}
      permissions={user.permissions}
    >
      {children}
    </AdminShell>
  );
}
