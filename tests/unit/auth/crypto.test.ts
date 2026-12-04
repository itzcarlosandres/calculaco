import "./test-env";

import { describe, expect, it } from "vitest";

import {
  decryptSecret,
  encryptSecret,
  hashPassword,
  hashToken,
  keyFingerprint,
  privacyHash,
  randomToken,
  safeEqual,
  tryDecryptSecret,
  verifyPassword,
  verifyTokenHash,
} from "@/lib/crypto";

/**
 * Pruebas del módulo criptográfico compartido: cifrado AES-256-GCM de secretos
 * en reposo, hashing bcrypt de contraseñas y hash de tokens de un solo uso.
 * No dependen de red ni de base de datos.
 */
describe("cifrado de secretos (AES-256-GCM)", () => {
  it("hace roundtrip de un secreto", () => {
    const plaintext = "JBSWY3DPEHPK3PXP";
    const encrypted = encryptSecret(plaintext);

    expect(encrypted.startsWith("v1.")).toBe(true);
    expect(encrypted).not.toContain(plaintext);
    expect(decryptSecret(encrypted)).toBe(plaintext);
  });

  it("usa un IV distinto por operación (mismo texto, distinto cifrado)", () => {
    const plaintext = "mismo-secreto";
    expect(encryptSecret(plaintext)).not.toBe(encryptSecret(plaintext));
  });

  it("soporta textos largos y unicode", () => {
    const plaintext = "áéíóú-ñ-🔐-" + "x".repeat(500);
    expect(decryptSecret(encryptSecret(plaintext))).toBe(plaintext);
  });

  it("falla si el texto cifrado fue alterado", () => {
    const encrypted = encryptSecret("secreto");
    const parts = encrypted.split(".");
    const tampered = [...parts];

    // Se altera un carácter intermedio del bloque de datos: siempre afecta bits
    // significativos (el último carácter base64url puede tener bits de relleno
    // ignorados por el decodificador).
    const data = tampered[3] ?? "";
    const index = Math.floor(data.length / 2);
    tampered[3] =
      data.slice(0, index) +
      (data[index] === "A" ? "B" : "A") +
      data.slice(index + 1);

    expect(() => decryptSecret(tampered.join("."))).toThrow();
  });

  it("devuelve cadena vacía para entradas vacías", () => {
    expect(encryptSecret("")).toBe("");
    expect(decryptSecret("")).toBe("");
    expect(tryDecryptSecret(null)).toBeNull();
  });

  it("`tryDecryptSecret` devuelve null en lugar de lanzar", () => {
    expect(tryDecryptSecret("formato-invalido")).toBeNull();
    expect(tryDecryptSecret(encryptSecret("ok"))).toBe("ok");
  });
});

describe("contraseñas (bcrypt)", () => {
  it("verifica una contraseña correcta y rechaza una incorrecta", async () => {
    const hash = await hashPassword("Contraseña-Segura-2026!");

    expect(hash.startsWith("$2")).toBe(true);
    expect(await verifyPassword("Contraseña-Segura-2026!", hash)).toBe(true);
    expect(await verifyPassword("otra-contraseña", hash)).toBe(false);
  });

  it("rechaza hashes con formato inválido sin lanzar", async () => {
    expect(await verifyPassword("cualquiera", "no-es-un-hash")).toBe(false);
  });
});

describe("tokens de un solo uso", () => {
  it("genera tokens aleatorios URL-safe y únicos", () => {
    const first = randomToken(32);
    const second = randomToken(32);

    expect(first).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(first.length).toBeGreaterThan(40);
    expect(first).not.toBe(second);
  });

  it("hashea el token de forma determinista e irreversible", () => {
    const token = randomToken(32);
    const hash = hashToken(token);

    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hashToken(token)).toBe(hash);
    expect(hash).not.toContain(token);
    expect(hashToken(`${token}x`)).not.toBe(hash);
  });

  it("verifica el token contra su hash", () => {
    const token = randomToken(32);
    const hash = hashToken(token);

    expect(verifyTokenHash(token, hash)).toBe(true);
    expect(verifyTokenHash(`${token}x`, hash)).toBe(false);
    expect(verifyTokenHash("", hash)).toBe(false);
  });

  it("compara cadenas en tiempo constante con longitudes distintas", () => {
    expect(safeEqual("abc", "abc")).toBe(true);
    expect(safeEqual("abc", "abd")).toBe(false);
    expect(safeEqual("abc", "abcd")).toBe(false);
  });
});

describe("datos personales hasheados", () => {
  it("hashea la IP de forma estable y distinta por valor", () => {
    expect(privacyHash("190.1.2.3")).toBe(privacyHash("190.1.2.3"));
    expect(privacyHash("190.1.2.3")).not.toBe(privacyHash("190.1.2.4"));
    expect(privacyHash("")).toBe("");
  });

  it("enmascara API keys para mostrarlas en el panel", () => {
    expect(keyFingerprint("sk-1234567890")).toBe("7890");
    expect(keyFingerprint("abc")).toBe("abc");
  });
});
