import type { Metadata } from "next";
import type { ReactNode } from "react";

/**
 * Layout de las pantallas de autenticación (`/login`, `/login/2fa`,
 * `/recuperar-contrasena`, `/restablecer-contrasena/[token]`).
 *
 * Uso de Tailwind mínimo y accesible mientras `components/ui` (otro workstream)
 * termina el design system. Las páginas son `noindex` a nivel de metadata.
 */

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main
      id="contenido-principal"
      className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10 sm:py-16"
    >
      <div className="w-full max-w-md">{children}</div>
    </main>
  );
}
