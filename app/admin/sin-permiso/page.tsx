import { Card, CardContent } from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { logoutAction } from "@/features/auth/actions/logout";
import { Lock } from "lucide-react";
import Link from "next/link";

/**
 * Página de acceso denegado (403). `lib/auth/session.ts` redirige aquí cuando
 * falta un permiso. Es amable, explica el motivo y ofrece una salida: volver al
 * dashboard (si tiene permiso) o cerrar sesión con otra cuenta.
 *
 * Se sirve deliberadamente sin el shell del panel: un usuario sin
 * `dashboard.view` no debe ver el menú administrativo.
 */

export const metadata = {
  title: "Acceso denegado",
  robots: { index: false, follow: false },
};

export default function SinPermisoPage() {
  return (
    <main
      id="contenido-principal"
      className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col justify-center px-4 py-12 sm:px-6"
    >
      <Card>
        <CardHeader>
          <div className="mb-2 grid size-11 place-items-center rounded-full bg-warning-soft text-warning-soft-foreground">
            <Lock aria-hidden="true" className="size-5" />
          </div>
          <CardTitle>No tienes permiso para entrar aquí</CardTitle>
          <CardDescription>
            Tu cuenta está activa, pero el rol asignado no incluye el permiso
            necesario para esta sección del panel.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Alert variant="warning">
            <AlertTitle>¿Por qué ocurre?</AlertTitle>
            <AlertDescription>
              Cada sección del panel exige un permiso concreto (por ejemplo,
              «Gestionar usuarios» o «Ver auditoría»). Si crees que deberías
              tener acceso, pide a un superadministrador que revise tus roles en
              <span className="font-medium"> Usuarios → Roles</span>.
            </AlertDescription>
          </Alert>

          <div className="flex flex-col gap-2 sm:flex-row">
            <Button asChild>
              <Link href="/admin">Volver al dashboard</Link>
            </Button>
            <form action={logoutAction}>
              <Button type="submit" variant="outline">
                Cerrar sesión e iniciar con otra cuenta
              </Button>
            </form>
          </div>
        </CardContent>
      </Card>
    </main>
  );
}
