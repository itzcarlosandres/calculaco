import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { LoginForm } from "@/features/auth/components/login-form";
import {
  AuthCard,
  authLinkClassName,
} from "@/features/auth/components/ui";
import { safeNextPath } from "@/lib/auth/redirects";
import { getSessionUser } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "Iniciar sesión",
  description: "Acceso al panel administrativo de CalculaCO.",
  robots: { index: false, follow: false },
};

/**
 * `/login`: formulario de correo y contraseña.
 *
 * Si ya hay sesión válida se redirige al destino (`next` o `/admin`). Cuando la
 * cuenta tiene segundo factor, la Server Action lleva a `/login/2fa`.
 */
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const params = await searchParams;
  const nextPath = safeNextPath(params.next);

  const user = await getSessionUser();
  if (user) redirect(nextPath);

  return (
    <AuthCard
      title="Iniciar sesión"
      description="Acceso al panel administrativo de CalculaCO."
      footer={
        <p>
          ¿Problemas para entrar? Escribe a un administrador del sistema. Nunca
          compartas tu contraseña ni tus códigos de verificación.
        </p>
      }
    >
      <LoginForm nextPath={nextPath} />

      <p className="mt-4 text-center text-xs text-slate-500">
        <Link href="/" className={authLinkClassName}>
          Ir al sitio público
        </Link>
      </p>
    </AuthCard>
  );
}
