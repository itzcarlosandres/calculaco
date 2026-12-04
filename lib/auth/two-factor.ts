import { randomBytes } from "node:crypto";

import { Prisma } from "@prisma/client";
import { toDataURL } from "qrcode";

import { prisma } from "@/lib/db";
import {
  encryptSecret,
  hashPassword,
  tryDecryptSecret,
  verifyPassword,
} from "@/lib/crypto";
import {
  RECOVERY_CODE_COUNT,
  RECOVERY_CODE_LENGTH,
  TWO_FACTOR_ISSUER,
} from "@/lib/auth/constants";
import { TwoFactorError } from "@/lib/auth/errors";
import type { AuthDbUser } from "@/lib/auth/types";
import {
  buildOtpAuthUrl,
  formatRecoveryCode,
  generateTotpSecret,
  isTotpCode,
  normalizeRecoveryCode,
  verifyTotp,
} from "@/lib/auth/totp";

/**
 * Segundo factor TOTP (RFC 6238) y códigos de recuperación.
 *
 * - El secreto TOTP se guarda cifrado (`encryptSecret`) en
 *   `User.twoFactorSecret`; mientras el usuario no confirme un código válido,
 *   `twoFactorEnabled` permanece en `false` y ese secreto es solo un borrador de
 *   enrolamiento.
 * - Los códigos de recuperación se guardan como hashes bcrypt en
 *   `User.recoveryCodes` (arreglo JSON) y se consumen al usarse.
 * - El QR (`qrcode.toDataURL`) se genera en el servidor desde una Server Action;
 *   nunca se envía el secreto a un tercero.
 */

const RECOVERY_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export type TwoFactorUser = Pick<
  AuthDbUser,
  "id" | "email" | "twoFactorEnabled" | "twoFactorSecret" | "recoveryCodes"
>;

export type TwoFactorEnrollment = {
  /** URL `otpauth://` para aplicaciones autenticadoras. */
  otpauthUrl: string;
  /** PNG en data URL listo para `<img src>`. */
  qrDataUrl: string;
  /** Clave en base32 para ingreso manual (se muestra una sola vez). */
  manualEntryKey: string;
};

export type TwoFactorVerification =
  | { ok: true; method: "totp" | "recovery" }
  | { ok: false; reason: "missing-secret" | "invalid-code" };

/** Genera un código de recuperación de 10 caracteres base32 (sin sesgo de módulo). */
function generateRecoveryCode(): string {
  const bytes = randomBytes(RECOVERY_CODE_LENGTH);
  let code = "";
  for (const byte of bytes) {
    code += RECOVERY_ALPHABET[byte % RECOVERY_ALPHABET.length];
  }
  return code;
}

/** Normaliza `User.recoveryCodes` (JSON) a un arreglo de hashes. */
export function readRecoveryCodeHashes(value: Prisma.JsonValue): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

/** Genera códigos de recuperación en claro y sus hashes bcrypt. */
async function buildRecoveryCodes(): Promise<{
  plainCodes: string[];
  hashedCodes: string[];
}> {
  const plainCodes = Array.from({ length: RECOVERY_CODE_COUNT }, () =>
    generateRecoveryCode(),
  );
  const hashedCodes = await Promise.all(
    plainCodes.map((code) => hashPassword(code)),
  );
  return { plainCodes, hashedCodes };
}

/**
 * Inicia el enrolamiento: genera un secreto, lo guarda cifrado como borrador y
 * devuelve el QR. Si el usuario ya tiene 2FA activo lanza `TwoFactorError`.
 */
export async function beginTwoFactorEnrollment(
  userId: string,
): Promise<TwoFactorEnrollment> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, twoFactorEnabled: true },
  });

  if (!user) {
    throw new TwoFactorError("missing-secret", "El usuario no existe.");
  }
  if (user.twoFactorEnabled) {
    throw new TwoFactorError(
      "already-enabled",
      "La verificación en dos pasos ya está activa.",
    );
  }

  const secret = generateTotpSecret();
  await prisma.user.update({
    where: { id: userId },
    data: {
      // Borrador: no habilita 2FA hasta que se confirme un código válido.
      twoFactorSecret: encryptSecret(secret),
      twoFactorEnabled: false,
    },
  });

  const otpauthUrl = buildOtpAuthUrl({
    issuer: TWO_FACTOR_ISSUER,
    accountName: user.email,
    secret,
  });

  const qrDataUrl = await toDataURL(otpauthUrl, {
    errorCorrectionLevel: "M",
    margin: 1,
    width: 240,
  });

  return { otpauthUrl, qrDataUrl, manualEntryKey: secret };
}

/**
 * Confirma el enrolamiento con un código TOTP válido y activa el segundo factor.
 * Devuelve los códigos de recuperación en claro (única vez que se muestran).
 */
export async function confirmTwoFactorEnrollment(
  userId: string,
  code: string,
): Promise<{ recoveryCodes: string[] }> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, twoFactorSecret: true, twoFactorEnabled: true },
  });

  if (!user) {
    throw new TwoFactorError("missing-secret", "El usuario no existe.");
  }
  if (user.twoFactorEnabled) {
    throw new TwoFactorError(
      "already-enabled",
      "La verificación en dos pasos ya está activa.",
    );
  }

  const secret = tryDecryptSecret(user.twoFactorSecret);
  if (!secret) {
    throw new TwoFactorError(
      "missing-secret",
      "No hay un secreto pendiente. Reinicia el enrolamiento.",
    );
  }

  if (!verifyTotp(secret, code)) {
    throw new TwoFactorError(
      "invalid-code",
      "El código no es válido. Verifica la hora de tu dispositivo e inténtalo de nuevo.",
    );
  }

  const { plainCodes, hashedCodes } = await buildRecoveryCodes();

  await prisma.user.update({
    where: { id: userId },
    data: {
      twoFactorEnabled: true,
      recoveryCodes: hashedCodes,
    },
  });

  return { recoveryCodes: plainCodes.map(formatRecoveryCode) };
}

/**
 * Verifica un código TOTP o un código de recuperación.
 *
 * Si se usa un código de recuperación válido, este se consume (se elimina del
 * arreglo de hashes). El llamador es responsable del límite de intentos.
 */
export async function verifyTwoFactorCode(
  user: TwoFactorUser,
  code: string,
): Promise<TwoFactorVerification> {
  const trimmed = code.trim();
  if (trimmed.length === 0) return { ok: false, reason: "invalid-code" };

  if (isTotpCode(trimmed)) {
    const secret = tryDecryptSecret(user.twoFactorSecret);
    if (!secret) return { ok: false, reason: "missing-secret" };
    return verifyTotp(secret, trimmed, { window: 1 })
      ? { ok: true, method: "totp" }
      : { ok: false, reason: "invalid-code" };
  }

  const normalized = normalizeRecoveryCode(trimmed);
  if (normalized.length !== RECOVERY_CODE_LENGTH) {
    return { ok: false, reason: "invalid-code" };
  }

  const hashes = readRecoveryCodeHashes(user.recoveryCodes ?? []);
  for (const [index, hash] of hashes.entries()) {
    const matches = await verifyPassword(normalized, hash);
    if (!matches) continue;

    const remaining = hashes.filter((_, position) => position !== index);
    await prisma.$transaction([
      prisma.user.update({
        where: { id: user.id },
        data: { recoveryCodes: remaining },
      }),
      prisma.auditLog.create({
        data: {
          actorId: user.id,
          actorEmail: user.email,
          action: "auth.two_factor.recovery_code_used",
          resourceType: "Auth",
          after: { remainingCodes: remaining.length },
        },
      }),
    ]);

    return { ok: true, method: "recovery" };
  }

  return { ok: false, reason: "invalid-code" };
}

/**
 * Regenera los códigos de recuperación.
 * Exige un código TOTP vigente o un código de recuperación válido como prueba de
 * posesión antes de reemplazar la lista.
 */
export async function regenerateRecoveryCodes(
  userId: string,
  code: string,
): Promise<{ recoveryCodes: string[] }> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      twoFactorEnabled: true,
      twoFactorSecret: true,
      recoveryCodes: true,
    },
  });

  if (!user || !user.twoFactorEnabled) {
    throw new TwoFactorError(
      "not-enabled",
      "La verificación en dos pasos no está activa.",
    );
  }

  const verification = await verifyTwoFactorCode(user, code);
  if (!verification.ok) {
    throw new TwoFactorError(
      "invalid-code",
      "El código de verificación no es válido.",
    );
  }

  const { plainCodes, hashedCodes } = await buildRecoveryCodes();
  await prisma.user.update({
    where: { id: userId },
    data: { recoveryCodes: hashedCodes },
  });
  return { recoveryCodes: plainCodes.map(formatRecoveryCode) };
}

/**
 * Desactiva el segundo factor. Exige la contraseña (si existe) y un código
 * vigente: una sesión robada no basta para desactivar la protección.
 */
export async function disableTwoFactor(
  userId: string,
  input: { password?: string; code: string },
): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      passwordHash: true,
      twoFactorEnabled: true,
      twoFactorSecret: true,
      recoveryCodes: true,
    },
  });

  if (!user) {
    throw new TwoFactorError("missing-secret", "El usuario no existe.");
  }
  if (!user.twoFactorEnabled) {
    throw new TwoFactorError(
      "not-enabled",
      "La verificación en dos pasos no está activa.",
    );
  }

  if (user.passwordHash) {
    const password = input.password ?? "";
    if (!password || !(await verifyPassword(password, user.passwordHash))) {
      throw new TwoFactorError(
        "invalid-password",
        "La contraseña no es correcta.",
      );
    }
  }

  const verification = await verifyTwoFactorCode(user, input.code);
  if (!verification.ok) {
    throw new TwoFactorError(
      "invalid-code",
      "El código de verificación no es válido.",
    );
  }

  await prisma.user.update({
    where: { id: userId },
    data: {
      twoFactorEnabled: false,
      twoFactorSecret: null,
      recoveryCodes: [],
    },
  });
}
