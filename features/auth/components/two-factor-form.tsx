"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";

import { verifyTwoFactorAction } from "@/features/auth/actions/two-factor";
import {
  twoFactorFormSchema,
  type TwoFactorFormValues,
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
 * Paso 2 del inicio de sesión: código TOTP de 6 dígitos o un código de
 * recuperación. La cookie del reto es httpOnly; el cliente nunca la ve.
 */
export function TwoFactorForm() {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<TwoFactorFormValues>({
    resolver: zodResolver(twoFactorFormSchema),
    defaultValues: { code: "" },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    setPending(true);

    try {
      const result = await verifyTwoFactorAction({ code: values.code });

      if (result.status === "ok") {
        router.replace(result.redirectTo);
        router.refresh();
        return;
      }

      setFormError(result.message);
    } catch {
      setFormError(
        "No fue posible verificar el código. Inténtalo de nuevo en unos segundos.",
      );
    } finally {
      setPending(false);
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <div>
        <label htmlFor="two-factor-code" className={authLabelClassName}>
          Código de verificación
        </label>
        <input
          id="two-factor-code"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          autoFocus
          spellCheck={false}
          className={authInputClassName}
          aria-invalid={errors.code ? true : undefined}
          aria-describedby={
            errors.code ? "two-factor-code-error" : "two-factor-code-help"
          }
          {...register("code")}
        />
        <p id="two-factor-code-help" className="mt-1 text-sm text-slate-600">
          Ingresa el código de 6 dígitos de tu aplicación autenticadora o uno de
          tus códigos de recuperación.
        </p>
        <FieldError
          id="two-factor-code-error"
          message={errors.code?.message}
        />
      </div>

      <button type="submit" className={authButtonClassName} disabled={pending}>
        {pending ? "Verificando…" : "Verificar código"}
      </button>

      {formError ? <FormAlert>{formError}</FormAlert> : null}

      <p className="text-center text-sm text-slate-600">
        <Link href="/login" className={authLinkClassName}>
          Volver a ingresar usuario y contraseña
        </Link>
      </p>
    </form>
  );
}
