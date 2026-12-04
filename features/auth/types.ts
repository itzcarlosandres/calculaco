/**
 * Tipos (solo tipo) de los resultados de las Server Actions de autenticación.
 *
 * Viven fuera de los archivos `"use server"` porque esos módulos únicamente
 * pueden exportar funciones asíncronas.
 */

export type LoginActionResult =
  | { status: "ok"; redirectTo: string }
  | { status: "two-factor" }
  | { status: "error"; message: string; fieldErrors?: Record<string, string> };

export type TwoFactorVerifyActionResult =
  | { status: "ok"; redirectTo: string }
  | { status: "error"; message: string; fieldErrors?: Record<string, string> };

export type ForgotPasswordActionResult =
  | { status: "ok" }
  | { status: "error"; message: string; fieldErrors?: Record<string, string> };

export type ResetPasswordActionResult =
  | { status: "ok" }
  | { status: "error"; message: string; issues?: string[] };

export type TwoFactorEnrollmentStartResult =
  | {
      ok: true;
      qrDataUrl: string;
      otpauthUrl: string;
      manualEntryKey: string;
    }
  | { ok: false; message: string };

export type TwoFactorEnrollmentConfirmResult =
  | { ok: true; recoveryCodes: string[] }
  | { ok: false; message: string };

export type RecoveryCodesActionResult =
  | { ok: true; recoveryCodes: string[] }
  | { ok: false; message: string };

export type SimpleActionResult = { ok: true } | { ok: false; message: string };
