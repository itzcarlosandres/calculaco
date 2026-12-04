"use client";

import { useState } from "react";

import {
  beginTwoFactorEnrollmentAction,
  confirmTwoFactorEnrollmentAction,
} from "@/features/auth/actions/two-factor";
import {
  authButtonClassName,
  authInputClassName,
  authLabelClassName,
  FieldError,
  FormAlert,
} from "@/features/auth/components/ui";
import type { TwoFactorEnrollmentStartResult } from "@/features/auth/types";

type Phase = "idle" | "scan" | "recovery-codes";

/**
 * Enrolamiento de verificación en dos pasos para el panel administrativo.
 *
 * El secreto y el QR se generan en el servidor (Server Action) y el usuario debe
 * confirmar un código TOTP antes de que `twoFactorEnabled` pase a `true`. Los
 * códigos de recuperación se muestran una única vez.
 *
 * La desactivación y la regeneración de códigos están disponibles como Server
 * Actions (`disableTwoFactorAction`, `regenerateRecoveryCodesAction`) para que
 * el panel las integre donde corresponda.
 */
export function TwoFactorEnrollment({
  alreadyEnabled = false,
}: {
  alreadyEnabled?: boolean;
}) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [enrollment, setEnrollment] =
    useState<TwoFactorEnrollmentStartResult | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function startEnrollment() {
    setError(null);
    setPending(true);
    try {
      const result = await beginTwoFactorEnrollmentAction();
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setEnrollment(result);
      setPhase("scan");
    } catch {
      setError("No fue posible iniciar el enrolamiento. Inténtalo de nuevo.");
    } finally {
      setPending(false);
    }
  }

  async function confirmEnrollment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setPending(true);
    try {
      const result = await confirmTwoFactorEnrollmentAction({ code });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setRecoveryCodes(result.recoveryCodes);
      setPhase("recovery-codes");
    } catch {
      setError("No fue posible confirmar el código. Inténtalo de nuevo.");
    } finally {
      setPending(false);
    }
  }

  if (alreadyEnabled) {
    return (
      <FormAlert tone="info">
        La verificación en dos pasos ya está activa en tu cuenta. Para
        desactivarla o regenerar los códigos de recuperación usa las acciones
        del panel de usuarios.
      </FormAlert>
    );
  }

  if (phase === "recovery-codes") {
    return (
      <div className="space-y-4">
        <FormAlert tone="success">
          La verificación en dos pasos quedó activa. Guarda estos códigos de
          recuperación en un lugar seguro: no se volverán a mostrar.
        </FormAlert>
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2" aria-label="Códigos de recuperación">
          {recoveryCodes.map((recoveryCode) => (
            <li
              key={recoveryCode}
              className="rounded-md border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-sm tracking-wider text-slate-900"
            >
              {recoveryCode}
            </li>
          ))}
        </ul>
        <p className="text-sm text-slate-600">
          Cada código sirve una sola vez y sustituye al código de 6 dígitos
          cuando no tengas acceso a la aplicación autenticadora.
        </p>
      </div>
    );
  }

  if (phase === "scan" && enrollment?.ok) {
    return (
      <div className="space-y-4">
        <p className="text-sm text-slate-700">
          Escanea el código QR con Google Authenticator, Authy, 1Password o
          Microsoft Authenticator y luego ingresa el código de 6 dígitos.
        </p>

        {/* eslint-disable-next-line @next/next/no-img-element -- QR en data URL generado en el servidor */}
        <img
          src={enrollment.qrDataUrl}
          alt="Código QR para configurar la verificación en dos pasos"
          width={240}
          height={240}
          className="mx-auto rounded-md border border-slate-200 bg-white p-3"
        />

        <div>
          <p className={authLabelClassName}>
            Clave para ingreso manual (base32)
          </p>
          <code className="mt-1 block break-all rounded-md border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-sm text-slate-900">
            {enrollment.manualEntryKey}
          </code>
        </div>

        <form onSubmit={confirmEnrollment} className="space-y-3" noValidate>
          <div>
            <label htmlFor="enrollment-code" className={authLabelClassName}>
              Código de 6 dígitos
            </label>
            <input
              id="enrollment-code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              value={code}
              onChange={(event) => setCode(event.target.value)}
              className={authInputClassName}
              aria-invalid={error ? true : undefined}
            />
            <FieldError id="enrollment-code-error" message={error ?? undefined} />
          </div>
          <button
            type="submit"
            className={authButtonClassName}
            disabled={pending || code.trim().length < 6}
          >
            {pending ? "Confirmando…" : "Confirmar y activar"}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-700">
        Protege tu cuenta con un segundo factor basado en TOTP (RFC 6238). Es
        obligatorio para administradores.
      </p>
      <button
        type="button"
        onClick={startEnrollment}
        disabled={pending}
        className={authButtonClassName}
      >
        {pending ? "Generando código QR…" : "Activar verificación en dos pasos"}
      </button>
      {error ? <FormAlert>{error}</FormAlert> : null}
    </div>
  );
}
