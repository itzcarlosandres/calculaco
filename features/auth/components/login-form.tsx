"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";

import { loginAction } from "@/features/auth/actions/login";
import {
  loginFormSchema,
  type LoginFormValues,
} from "@/features/auth/schemas";
import {
  authButtonClassName,
  authInputClassName,
  authLabelClassName,
  authLinkClassName,
  FieldError,
  FormAlert,
} from "@/features/auth/components/ui";

/**
 * Formulario de inicio de sesión (paso 1: correo y contraseña).
 * Usa `react-hook-form` + Zod en cliente; el servidor vuelve a validar.
 */
export function LoginForm({ nextPath }: { nextPath: string }) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginFormSchema),
    defaultValues: { email: "", password: "" },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    setPending(true);

    try {
      const result = await loginAction({ ...values, next: nextPath });

      if (result.status === "ok") {
        router.replace(result.redirectTo);
        router.refresh();
        return;
      }

      if (result.status === "two-factor") {
        router.push("/login/2fa");
        return;
      }

      setFormError(result.message);
    } catch {
      setFormError(
        "No fue posible iniciar sesión. Revisa tu conexión e inténtalo de nuevo.",
      );
    } finally {
      setPending(false);
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <div>
        <label htmlFor="login-email" className={authLabelClassName}>
          Correo electrónico
        </label>
        <input
          id="login-email"
          type="email"
          autoComplete="email"
          className={authInputClassName}
          aria-invalid={errors.email ? true : undefined}
          aria-describedby={errors.email ? "login-email-error" : undefined}
          {...register("email")}
        />
        <FieldError id="login-email-error" message={errors.email?.message} />
      </div>

      <div>
        <div className="flex items-baseline justify-between gap-2">
          <label htmlFor="login-password" className={authLabelClassName}>
            Contraseña
          </label>
          <Link
            href="/recuperar-contrasena"
            className="text-sm font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900"
          >
            ¿Olvidaste tu contraseña?
          </Link>
        </div>
        <input
          id="login-password"
          type="password"
          autoComplete="current-password"
          className={authInputClassName}
          aria-invalid={errors.password ? true : undefined}
          aria-describedby={
            errors.password ? "login-password-error" : undefined
          }
          {...register("password")}
        />
        <FieldError
          id="login-password-error"
          message={errors.password?.message}
        />
      </div>

      <button type="submit" className={authButtonClassName} disabled={pending}>
        {pending ? "Verificando…" : "Iniciar sesión"}
      </button>

      {formError ? <FormAlert>{formError}</FormAlert> : null}

      <p className="text-center text-sm text-slate-600">
        <Link href="/" className={authLinkClassName}>
          Volver al sitio
        </Link>
      </p>
    </form>
  );
}
