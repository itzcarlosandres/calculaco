import type { PermissionKey } from "@/lib/permissions";

/**
 * Errores tipados del módulo de autenticación.
 *
 * Se usan en Server Actions y en servicios para distinguir "no autenticado" de
 * "sin permiso" sin recurrir a comparar cadenas de mensajes. Las páginas
 * (`requirePermission`) redirigen; las acciones (`assertPermission`) lanzan.
 */

export type AuthorizationFailure = "unauthenticated" | "forbidden";

export class AuthorizationError extends Error {
  readonly code: AuthorizationFailure;
  readonly permission?: PermissionKey;

  constructor(
    code: AuthorizationFailure,
    message: string,
    options: { permission?: PermissionKey; cause?: unknown } = {},
  ) {
    super(message, { cause: options.cause });
    this.name = "AuthorizationError";
    this.code = code;
    this.permission = options.permission;
  }
}

export type TwoFactorFailureCode =
  | "already-enabled"
  | "not-enabled"
  | "missing-secret"
  | "invalid-code"
  | "invalid-password";

export class TwoFactorError extends Error {
  readonly code: TwoFactorFailureCode;

  constructor(code: TwoFactorFailureCode, message: string, options: { cause?: unknown } = {}) {
    super(message, { cause: options.cause });
    this.name = "TwoFactorError";
    this.code = code;
  }
}

export class PasswordPolicyError extends Error {
  readonly issues: string[];

  constructor(issues: string[]) {
    super(issues[0] ?? "La contraseña no cumple la política de seguridad.");
    this.name = "PasswordPolicyError";
    this.issues = issues;
  }
}

/** Motivo de un intento de inicio de sesión fallido (se guarda en `LoginAttempt.reason`). */
export type LoginFailureReason =
  | "invalid-credentials"
  | "unknown-user"
  | "locked"
  | "rate-limited"
  | "two-factor-required"
  | "invalid-two-factor"
  | "inactive-user";

export type PasswordResetFailureReason =
  | "invalid-token"
  | "expired-token"
  | "used-token"
  | "inactive-user"
  | "weak-password";

export class PasswordResetError extends Error {
  readonly code: PasswordResetFailureReason;
  readonly issues: string[];

  constructor(
    code: PasswordResetFailureReason,
    message: string,
    options: { issues?: string[]; cause?: unknown } = {},
  ) {
    super(message, { cause: options.cause });
    this.name = "PasswordResetError";
    this.code = code;
    this.issues = options.issues ?? [];
  }
}
