import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  randomUUID,
  timingSafeEqual,
} from "node:crypto";
import bcrypt from "bcryptjs";

import { serverEnv } from "@/lib/env";

/**
 * Utilidades criptográficas del servidor.
 *
 * - Cifrado en reposo de secretos (API keys de IA, secretos TOTP) con AES-256-GCM.
 * - Hashing de contraseñas con bcrypt (coste 12).
 * - Hashing de tokens de un solo uso (reset de contraseña, códigos de recuperación).
 *
 * Formato del texto cifrado: `v1.<ivBase64Url>.<tagBase64Url>.<datosBase64Url>`
 * El prefijo de versión permite rotar la clave con APP_ENCRYPTION_KEY_PREVIOUS.
 */

const ALGORITHM = "aes-256-gcm";
const VERSION = "v1";
const BCRYPT_ROUNDS = 12;

function decodeKey(value: string, name: string): Buffer {
  const key = Buffer.from(value, "base64");
  if (key.length !== 32) {
    throw new Error(
      `${name} debe ser una clave base64 de 32 bytes (recibidos ${key.length})`,
    );
  }
  return key;
}

function currentKey(): Buffer {
  return decodeKey(serverEnv().APP_ENCRYPTION_KEY, "APP_ENCRYPTION_KEY");
}

function previousKey(): Buffer | null {
  const value = serverEnv().APP_ENCRYPTION_KEY_PREVIOUS;
  if (!value) return null;
  return decodeKey(value, "APP_ENCRYPTION_KEY_PREVIOUS");
}

function toBase64Url(buffer: Buffer): string {
  return buffer
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function fromBase64Url(value: string): Buffer {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padding = normalized.length % 4 === 0 ? "" : "=".repeat(4 - (normalized.length % 4));
  return Buffer.from(normalized + padding, "base64");
}

/** Cifra un secreto. Devuelve `null` si la entrada está vacía. */
export function encryptSecret(plaintext: string): string {
  if (!plaintext) return "";
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGORITHM, currentKey(), iv);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return [
    VERSION,
    toBase64Url(iv),
    toBase64Url(tag),
    toBase64Url(encrypted),
  ].join(".");
}

/** Descifra un secreto. Lanza si el formato o la clave no son válidos. */
export function decryptSecret(payload: string): string {
  if (!payload) return "";
  const parts = payload.split(".");
  if (parts.length !== 4 || parts[0] !== VERSION) {
    throw new Error("Formato de secreto cifrado no reconocido");
  }
  const [, ivPart, tagPart, dataPart] = parts;
  const iv = fromBase64Url(ivPart ?? "");
  const tag = fromBase64Url(tagPart ?? "");
  const data = fromBase64Url(dataPart ?? "");

  const candidates: Buffer[] = [currentKey()];
  const previous = previousKey();
  if (previous) candidates.push(previous);

  let lastError: unknown = null;
  for (const key of candidates) {
    try {
      const decipher = createDecipheriv(ALGORITHM, key, iv);
      decipher.setAuthTag(tag);
      return Buffer.concat([
        decipher.update(data),
        decipher.final(),
      ]).toString("utf8");
    } catch (error) {
      lastError = error;
    }
  }

  throw new Error("No fue posible descifrar el secreto con las claves configuradas", {
    cause: lastError,
  });
}

/** Descifra de forma segura: devuelve `null` en lugar de lanzar. */
export function tryDecryptSecret(payload: string | null): string | null {
  if (!payload) return null;
  try {
    return decryptSecret(payload);
  } catch {
    return null;
  }
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_ROUNDS);
}

export async function verifyPassword(
  password: string,
  hash: string,
): Promise<boolean> {
  try {
    return await bcrypt.compare(password, hash);
  } catch {
    return false;
  }
}

/** SHA-256 hexadecimal (búsquedas deterministas, checksums, hash de IP). */
export function sha256(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

/** HMAC-SHA256 hexadecimal con clave del servidor. */
export function hmacSha256(value: string, secret = serverEnv().AUTH_SECRET): string {
  return createHmac("sha256", secret).update(value, "utf8").digest("hex");
}

/**
 * Hash de datos personales (IP, user-agent) con sal del servidor: permite
 * agrupar sin almacenar el dato original en claro.
 */
export function privacyHash(value: string): string {
  if (!value) return "";
  return hmacSha256(value, `${serverEnv().AUTH_SECRET}:privacy`);
}

/** Token aleatorio URL-safe (32 bytes ≈ 43 caracteres). */
export function randomToken(bytes = 32): string {
  return toBase64Url(randomBytes(bytes));
}

/** Identificador aleatorio. */
export function randomId(): string {
  return randomUUID();
}

/** Comparación en tiempo constante de dos cadenas. */
export function safeEqual(a: string, b: string): boolean {
  const bufferA = Buffer.from(a, "utf8");
  const bufferB = Buffer.from(b, "utf8");
  if (bufferA.length !== bufferB.length) return false;
  return timingSafeEqual(bufferA, bufferB);
}

/** Hash de token de un solo uso (no reversible). */
export function hashToken(token: string): string {
  return sha256(`${token}:${serverEnv().AUTH_SECRET}`);
}

/** Verifica un token de un solo uso contra su hash almacenado. */
export function verifyTokenHash(token: string, storedHash: string): boolean {
  return safeEqual(hashToken(token), storedHash);
}

/** Últimos 4 caracteres de una API key, para mostrarla enmascarada. */
export function keyFingerprint(apiKey: string): string {
  const trimmed = apiKey.trim();
  return trimmed.length <= 4 ? trimmed : trimmed.slice(-4);
}
