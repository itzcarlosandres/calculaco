"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";

import { requestPasswordResetAction } from "@/features/auth/actions/password-reset";
import {
  forgotPasswordFormSchema,
  type ForgotPasswordFormValues,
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
 * Solicitud de enlace de restablecimiento.
 *
 * La respuesta es siempre la misma (exista o no la cuenta) para no permitir la
 * enumeración de usuarios.
 */
export function ForgotPasswordForm() {
  const [done, setDone] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ForgotPasswordFormValues>({
    resolver: zodResolver(forgotPasswordFormSchema),
    defaultValues: { email: "" },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    setPending(true);

    try {
      const result = await requestPasswordResetAction({ email: values.email });

      if (result.status === "ok") {
        setDone(true);
        return;
      }

      setFormError(result.message);
    } catch {
      setFormError(
        "No fue posible procesar la solicitud. Inténtalo de nuevo en unos minutos.",
      );
    } finally {
      setPending(false);
    }
  });

  if (done) {
    return (
      <div className="space-y-4">
        <FormAlert tone="success">
          Si el correo está registrado, enviamos un enlace para restablecer la
          contraseña. Revisa tu bandeja de entrada y la carpeta de spam.
        </FormAlert>
        <p className="text-sm text-slate-600">
          El enlace es válido durante 1 hora y solo puede usarse una vez.
        </p>
        <p className="text-center text-sm">
          <Link href="/login" className={authLinkClassName}>
            Volver a iniciar sesión
          </Link>
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <div>
        <label htmlFor="forgot-email" className={authLabelClassName}>
          Correo electrónico
        </label>
        <input
          id="forgot-email"
          type="email"
          autoComplete="email"
          className={authInputClassName}
          aria-invalid={errors.email ? true : undefined}
          aria-describedby={errors.email ? "forgot-email-error" : undefined}
          {...register("email")}
        />
        <FieldError id="forgot-email-error" message={errors.email?.message} />
      </div>

      <button type="submit" className={authButtonClassName} disabled={pending}>
        {pending ? "Enviando…" : "Enviar enlace de restablecimiento"}
      </button>

      {formError ? <FormAlert>{formError}</FormAlert> : null}

      <p className="text-center text-sm text-slate-600">
        <Link href="/login" className={authLinkClassName}>
          Volver a iniciar sesión
        </Link>
      </p>
    </form>
  );
}
