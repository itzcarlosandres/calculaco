import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { TwoFactorForm } from "@/features/auth/components/two-factor-form";
import { AuthCard } from "@/features/auth/components/ui";
import { hasPendingTwoFactorChallenge } from "@/lib/auth/cookies";

export const metadata: Metadata = {
  title: "Verificación en dos pasos",
  description: "Confirma tu identidad con un código de verificación.",
  robots: { index: false, follow: false },
};

/**
 * `/login/2fa`: segundo paso del inicio de sesión.
 * Solo es accesible con un reto pendiente vigente (cookie httpOnly cifrada).
 */
export default async function TwoFactorLoginPage() {
  const pending = await hasPendingTwoFactorChallenge();
  if (!pending) redirect("/login");

  return (
    <AuthCard
      title="Verificación en dos pasos"
      description="Tu cuenta está protegida con un segundo factor."
    >
      <TwoFactorForm />
    </AuthCard>
  );
}
