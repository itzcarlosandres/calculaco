import type { Metadata } from "next";
import Link from "next/link";

import { ResetPasswordForm } from "@/features/auth/components/reset-password-form";
import {
  AuthCard,
  authLinkClassName,
  FormAlert,
} from "@/features/auth/components/ui";
import { validatePasswordResetToken } from "@/lib/auth/password-reset";

export const metadata: Metadata = {
  title: "Restablecer contraseña",
  description: "Crea una nueva contraseña para tu cuenta de CalculaCO.",
  robots: { index: false, follow: false },
};

/**
 * `/restablecer-contrasena/[token]`: valida el token en el servidor antes de
 * mostrar el formulario. El token es de un solo uso y dura 1 hora.
 */
export default async function ResetPasswordPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const validation = await validatePasswordResetToken(token);

  if (!validation.valid) {
    const message =
      validation.reason === "expired-token"
        ? "El enlace expiró. Los enlaces de restablecimiento duran 1 hora."
        : "El enlace no es válido o ya fue usado.";

    return (
      <AuthCard title="Enlace no disponible" description={message}>
        <div className="space-y-4">
          <FormAlert tone="error">
            Por seguridad, solicita un enlace nuevo y úsalo una sola vez.
          </FormAlert>
          <p className="text-center text-sm">
            <Link href="/recuperar-contrasena" className={authLinkClassName}>
              Solicitar un enlace nuevo
            </Link>
          </p>
          <p className="text-center text-sm">
            <Link href="/login" className={authLinkClassName}>
              Volver a iniciar sesión
            </Link>
          </p>
        </div>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title="Crea una nueva contraseña"
      description={`Cuenta: ${validation.email}`}
    >
      <ResetPasswordForm token={token} email={validation.email} />
    </AuthCard>
  );
}
