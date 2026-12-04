import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * Primitivas visuales mínimas de las pantallas de autenticación.
 *
 * `components/ui` lo construye otro workstream en paralelo; hasta que esté
 * disponible, estas clases Tailwind mantienen las pantallas accesibles y
 * consistentes sin crear archivos en `components/ui`.
 */

export const authCardClassName =
  "w-full rounded-xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8";

export const authLabelClassName =
  "block text-sm font-medium text-slate-900";

export const authInputClassName =
  "mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-slate-900 shadow-sm placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1 aria-[invalid=true]:border-red-600";

export const authButtonClassName =
  "inline-flex w-full items-center justify-center rounded-md bg-blue-700 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60";

export const authLinkClassName =
  "font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900";

export function AuthCard({
  title,
  description,
  children,
  footer,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <section className={authCardClassName} aria-labelledby="auth-title">
      <h1
        id="auth-title"
        className="text-balance text-2xl font-semibold tracking-tight text-slate-900"
      >
        {title}
      </h1>
      {description ? (
        <p className="mt-2 text-sm text-slate-600">{description}</p>
      ) : null}
      <div className="mt-6">{children}</div>
      {footer ? (
        <div className="mt-6 border-t border-slate-200 pt-4 text-sm text-slate-600">
          {footer}
        </div>
      ) : null}
    </section>
  );
}

/** Mensaje de error accesible asociado a un campo. */
export function FieldError({
  id,
  message,
  className,
}: {
  id: string;
  message?: string;
  className?: string;
}) {
  if (!message) return null;
  return (
    <p
      id={id}
      role="alert"
      className={cn("mt-1 text-sm font-medium text-red-700", className)}
    >
      {message}
    </p>
  );
}

/** Aviso global del formulario (errores de credenciales, límite de tasa…). */
export function FormAlert({
  tone = "error",
  children,
}: {
  tone?: "error" | "success" | "info";
  children: ReactNode;
}) {
  const toneClassName =
    tone === "error"
      ? "border-red-300 bg-red-50 text-red-900"
      : tone === "success"
        ? "border-green-300 bg-green-50 text-green-900"
        : "border-blue-300 bg-blue-50 text-blue-900";

  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      aria-live="polite"
      className={cn("mt-4 rounded-md border px-3 py-2 text-sm", toneClassName)}
    >
      {children}
    </div>
  );
}
