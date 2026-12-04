"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";

import { resetPasswordAction } from "@/features/auth/actions/password-reset";
import { createResetPasswordFormSchema } from "@/features/auth/schemas";
import { PASSWORD_POLICY_DESCRIPTION } from "@/lib/auth/password-policy";
import {
  authButtonClassName,
  authInputClassName,
  authLabelClassName,
  authLinkClassName,
  FieldError,
  FormAlert,
} from "@/features/auth/components/ui";

type ResetPasswordValues = {
  password: string;
  confirmPassword: string;
};

/**
 * Formulario de restablecimiento (token de un solo uso).
 * La contraseña se valida en cliente con la política; el servidor la vuelve a
 * validar junto con la vigencia del token.
 */
export function ResetPasswordForm({
  token,
  email,
}: {
  token: string;
  email: string;
}) {
  const [done, setDone] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [issues, setIssues] = useState<string[]>([]);
  const [pending, setPending] = useState(false);

  const schema = useMemo(
    () => createResetPasswordFormSchema(email),
    [email],
  );

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ResetPasswordValues>({
    resolver: zodResolver(schema),
    defaultValues: { password: "", confirmPassword: "" },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    setIssues([]);
    setPending(true);

    try {
      const result = await resetPasswordAction({
        token,
        password: values.password,
        confirmPassword: values.confirmPassword,
      });

      if (result.status === "ok") {
        setDone(true);
        return;
      }

      setFormError(result.message);
      setIssues(result.issues ?? []);
    } catch {
      setFormError(
        "No fue posible restablecer la contraseña. Inténtalo de nuevo en unos minutos.",
      );
    } finally {
      setPending(false);
    }
  });

  if (done) {
    return (
      <div className="space-y-4">
        <FormAlert tone="success">
          Tu contraseña se actualizó correctamente. Por seguridad cerramos todas
          las sesiones abiertas de tu cuenta.
        </FormAlert>
        <p className="text-center text-sm">
          <Link href="/login" className={authLinkClassName}>
            Iniciar sesión con la nueva contraseña
          </Link>
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <div>
        <label htmlFor="reset-password" className={authLabelClassName}>
          Nueva contraseña
        </label>
        <input
          id="reset-password"
          type="password"
          autoComplete="new-password"
          minLength={12}
          className={authInputClassName}
          aria-invalid={errors.password ? true : undefined}
          aria-describedby={
            errors.password ? "reset-password-error" : "reset-password-help"
          }
          {...register("password")}
        />
        <p id="reset-password-help" className="mt-1 text-sm text-slate-600">
          {PASSWORD_POLICY_DESCRIPTION}
        </p>
        <FieldError
          id="reset-password-error"
          message={errors.password?.message}
        />
      </div>

      <div>
        <label htmlFor="reset-password-confirm" className={authLabelClassName}>
          Confirma la contraseña
        </label>
        <input
          id="reset-password-confirm"
          type="password"
          autoComplete="new-password"
          minLength={12}
          className={authInputClassName}
          aria-invalid={errors.confirmPassword ? true : undefined}
          aria-describedby={
            errors.confirmPassword
              ? "reset-password-confirm-error"
              : undefined
          }
          {...register("confirmPassword")}
        />
        <FieldError
          id="reset-password-confirm-error"
          message={errors.confirmPassword?.message}
        />
      </div>

      <button type="submit" className={authButtonClassName} disabled={pending}>
        {pending ? "Actualizando…" : "Guardar nueva contraseña"}
      </button>

      {formError ? <FormAlert>{formError}</FormAlert> : null}

      {issues.length > 1 ? (
        <ul className="list-disc space-y-1 pl-5 text-sm text-red-800">
          {issues.map((issue) => (
            <li key={issue}>{issue}</li>
          ))}
        </ul>
      ) : null}
    </form>
  );
}
