"use client";

import { useFormStatus } from "react-dom";

import { logoutAction } from "@/features/auth/actions/logout";
import { authButtonClassName } from "@/features/auth/components/ui";
import { cn } from "@/lib/utils";

function LogoutSubmitButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      className={cn(authButtonClassName, "w-auto")}
      disabled={pending}
    >
      {pending ? "Cerrando sesión…" : label}
    </button>
  );
}

/** Botón de cierre de sesión: revoca la sesión en la base de datos y la cookie. */
export function LogoutButton({ label = "Cerrar sesión" }: { label?: string }) {
  return (
    <form action={logoutAction}>
      <LogoutSubmitButton label={label} />
    </form>
  );
}
