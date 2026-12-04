import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

import {
  TOTP_DIGITS,
  TOTP_PERIOD_SECONDS,
  TOTP_SECRET_BYTES,
  TOTP_WINDOW,
} from "@/lib/auth/constants";

/**
 * Implementación propia de TOTP (RFC 6238) sobre `node:crypto`.
 *
 * Decisiones:
 * - HMAC-SHA1, 30 s por paso y 6 dígitos: el perfil que aceptan Google
 *   Authenticator, Authy, 1Password y Microsoft Authenticator.
 * - Ventana de verificación ±1 paso para tolerar desfase de reloj sin ampliar
 *   demasiado la superficie de replay.
 * - El secreto se transporta en base32 sin relleno (RFC 4648) y el servidor lo
 *   cifra en reposo antes de guardarlo (`User.twoFactorSecret`).
 * - Funciones puras y sin dependencias de Next/Prisma: se prueban con los
 *   vectores oficiales del RFC en `tests/unit/auth/totp.test.ts`.
 */

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

/** Decodifica base32 (RFC 4648, sin relleno). Acepta espacios y minúsculas. */
export function base32Decode(input: string): Buffer {
  const normalized = input
    .toUpperCase()
    .replace(/[\s-]/g, "")
    .replace(/=+$/g, "");

  if (normalized.length === 0) {
    throw new Error("El secreto TOTP está vacío");
  }

  let bits = 0;
  let value = 0;
  const bytes: number[] = [];

  for (const char of normalized) {
    const index = BASE32_ALPHABET.indexOf(char);
    if (index === -1) {
      throw new Error(`Carácter base32 inválido: "${char}"`);
    }
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }

  return Buffer.from(bytes);
}

/** Codifica bytes en base32 (RFC 4648) sin relleno. */
export function base32Encode(input: Buffer): string {
  if (input.length === 0) return "";

  let bits = 0;
  let value = 0;
  let output = "";

  for (const byte of input) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }

  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }

  return output;
}

/** Genera un secreto TOTP aleatorio codificado en base32 (160 bits por defecto). */
export function generateTotpSecret(bytes = TOTP_SECRET_BYTES): string {
  return base32Encode(randomBytes(bytes));
}

/** HOTP (RFC 4226) con los parámetros indicados. Devuelve el código con `digits` dígitos. */
function hotp(key: Buffer, counter: number, digits: number): string {
  const counterBuffer = Buffer.alloc(8);
  counterBuffer.writeBigUInt64BE(BigInt(counter));

  const digest = createHmac("sha1", key).update(counterBuffer).digest();
  const offset = digest[digest.length - 1]! & 0x0f;

  const binary =
    ((digest[offset]! & 0x7f) << 24) |
    ((digest[offset + 1]! & 0xff) << 16) |
    ((digest[offset + 2]! & 0xff) << 8) |
    (digest[offset + 3]! & 0xff);

  const code = binary % 10 ** digits;
  return code.toString().padStart(digits, "0");
}

export type TotpOptions = {
  /** Marca de tiempo en milisegundos (por defecto `Date.now()`). */
  timestampMs?: number;
  digits?: number;
  periodSeconds?: number;
};

/** Calcula el código TOTP vigente para un paso de tiempo determinado. */
export function generateTotp(secret: string, options: TotpOptions = {}): string {
  const digits = options.digits ?? TOTP_DIGITS;
  const period = options.periodSeconds ?? TOTP_PERIOD_SECONDS;
  const timestampMs = options.timestampMs ?? Date.now();
  const counter = Math.floor(timestampMs / 1000 / period);
  return hotp(base32Decode(secret), counter, digits);
}

/** Normaliza un código introducido por el usuario (quita espacios y guiones). */
export function normalizeTotpCode(value: string): string {
  return value.replace(/[\s-]/g, "");
}

/** `true` si el texto tiene forma de código TOTP (6 a 8 dígitos). */
export function isTotpCode(value: string): boolean {
  return /^\d{6,8}$/.test(normalizeTotpCode(value));
}

export type VerifyTotpOptions = TotpOptions & {
  /** Pasos de tiempo tolerados hacia atrás y hacia adelante. Por defecto 1. */
  window?: number;
};

/**
 * Compara el código recibido con los códigos de la ventana de tiempo actual.
 * La comparación es en tiempo constante.
 */
export function verifyTotp(
  secret: string,
  token: string,
  options: VerifyTotpOptions = {},
): boolean {
  const normalized = normalizeTotpCode(token);
  if (!/^\d{6,8}$/.test(normalized)) return false;

  const digits = options.digits ?? normalized.length;
  const period = options.periodSeconds ?? TOTP_PERIOD_SECONDS;
  const window = options.window ?? TOTP_WINDOW;
  const timestampMs = options.timestampMs ?? Date.now();

  const received = Buffer.from(normalized, "utf8");

  for (let offset = -window; offset <= window; offset += 1) {
    const candidate = generateTotp(secret, {
      timestampMs: timestampMs + offset * period * 1000,
      digits,
      periodSeconds: period,
    });
    const expected = Buffer.from(candidate, "utf8");
    if (
      expected.length === received.length &&
      timingSafeEqual(expected, received)
    ) {
      return true;
    }
  }

  return false;
}

/**
 * Construye la URL `otpauth://` que consumen las aplicaciones autenticadoras.
 * No contiene secretos del servidor más allá del propio secreto TOTP del usuario.
 */
export function buildOtpAuthUrl(input: {
  issuer: string;
  accountName: string;
  secret: string;
  digits?: number;
  periodSeconds?: number;
}): string {
  const digits = input.digits ?? TOTP_DIGITS;
  const period = input.periodSeconds ?? TOTP_PERIOD_SECONDS;
  const label = `${encodeURIComponent(input.issuer)}:${encodeURIComponent(
    input.accountName,
  )}`;
  const query = new URLSearchParams({
    secret: input.secret,
    issuer: input.issuer,
    algorithm: "SHA1",
    digits: String(digits),
    period: String(period),
  });
  return `otpauth://totp/${label}?${query.toString()}`;
}

/**
 * Formatea un código de recuperación para mostrarlo al usuario.
 * El valor almacenado (y el hash) es siempre la versión normalizada sin guiones.
 */
export function formatRecoveryCode(code: string): string {
  const normalized = code.toUpperCase().replace(/[^A-Z2-7]/g, "");
  if (normalized.length !== 10) return normalized;
  return `${normalized.slice(0, 5)}-${normalized.slice(5)}`;
}

/** Normaliza un código de recuperación introducido por el usuario. */
export function normalizeRecoveryCode(code: string): string {
  return code.toUpperCase().replace(/[^A-Z2-7]/g, "");
}
