import "./test-env";

import { describe, expect, it } from "vitest";

import { hashToken, randomToken, verifyTokenHash } from "@/lib/crypto";

/**
 * Hash de tokens de restablecimiento de contraseña.
 *
 * Regla de seguridad: en `PasswordResetToken.tokenHash` solo se guarda
 * `hashToken(token)`; el token en claro viaja únicamente por el correo y no es
 * recuperable desde la base de datos.
 */
describe("hash de tokens de restablecimiento", () => {
  it("produce un SHA-256 hexadecimal determinista", () => {
    const token = randomToken(32);
    const hash = hashToken(token);

    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hashToken(token)).toBe(hash);
  });

  it("no permite recuperar el token desde el hash", () => {
    const token = randomToken(32);
    const hash = hashToken(token);

    expect(hash.includes(token)).toBe(false);
    expect(hash.length).not.toBe(token.length);
  });

  it("vincula el hash al secreto del servidor (tokens distintos, hashes distintos)", () => {
    const first = randomToken(32);
    const second = randomToken(32);

    expect(hashToken(first)).not.toBe(hashToken(second));
  });

  it("valida el token correcto y rechaza variantes", () => {
    const token = randomToken(32);
    const storedHash = hashToken(token);

    expect(verifyTokenHash(token, storedHash)).toBe(true);
    expect(verifyTokenHash(token.toUpperCase(), storedHash)).toBe(
      token.toUpperCase() === token,
    );
    expect(verifyTokenHash(`${token}a`, storedHash)).toBe(false);
    expect(verifyTokenHash("", storedHash)).toBe(false);
    expect(verifyTokenHash(token, "")).toBe(false);
  });
});
