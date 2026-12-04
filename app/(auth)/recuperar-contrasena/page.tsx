import type { Metadata } from "next";

import { ForgotPasswordForm } from "@/features/auth/components/forgot-password-form";
import { AuthCard } from "@/features/auth/components/ui";

export const metadata: Metadata = {
  title: "Recuperar contraseña",
  description: "Solicita un enlace para restablecer tu contraseña.",
  robots: { index: false, follow: false },
};

/** `/recuperar-contrasena`: solicitud de enlace (sin enumeración de usuarios). */
export default function ForgotPasswordPage() {
  return (
    <AuthCard
      title="Recuperar contraseña"
      description="Te enviaremos un enlace de un solo uso para crear una contraseña nueva."
    >
      <ForgotPasswordForm />
    </AuthCard>
  );
}
