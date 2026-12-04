import { describe, expect, it } from "vitest";

import {
  base32Decode,
  base32Encode,
  buildOtpAuthUrl,
  formatRecoveryCode,
  generateTotp,
  generateTotpSecret,
  isTotpCode,
  normalizeRecoveryCode,
  verifyTotp,
} from "@/lib/auth/totp";

/**
 * Vectores de prueba oficiales del RFC 6238 (Apéndice B) para HMAC-SHA1 con el
 * secreto ASCII "12345678901234567890" (base32: GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ).
 */
const RFC_SECRET_BASE32 = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";

const RFC_6238_VECTORS = [
  { seconds: 59, sha1: "94287082" },
  { seconds: 1111111109, sha1: "07081804" },
  { seconds: 1111111111, sha1: "14050471" },
  { seconds: 1234567890, sha1: "89005924" },
  { seconds: 2000000000, sha1: "69279037" },
  { seconds: 20000000000, sha1: "65353130" },
] as const;

describe("base32 (RFC 4648)", () => {
  it("codifica el secreto de los vectores del RFC 6238", () => {
    expect(base32Encode(Buffer.from("12345678901234567890", "ascii"))).toBe(
      RFC_SECRET_BASE32,
    );
  });

  it("decodifica el secreto de los vectores del RFC 6238", () => {
    expect(base32Decode(RFC_SECRET_BASE32).toString("ascii")).toBe(
      "12345678901234567890",
    );
  });

  it("hace roundtrip con bytes arbitrarios", () => {
    const bytes = Buffer.from([0x00, 0xff, 0x10, 0x7a, 0x01, 0x80, 0x33]);
    expect([...base32Decode(base32Encode(bytes))]).toEqual([...bytes]);
  });

  it("ignora espacios, guiones y relleno", () => {
    const withSpaces = `${RFC_SECRET_BASE32.slice(0, 8)} ${RFC_SECRET_BASE32.slice(8)}==`;
    expect(base32Decode(withSpaces).toString("ascii")).toBe(
      "12345678901234567890",
    );
  });

  it("rechaza caracteres inválidos y secretos vacíos", () => {
    expect(() => base32Decode("ABC1")).toThrow(/base32/i);
    expect(() => base32Decode("")).toThrow(/vacío/i);
  });
});

describe("TOTP RFC 6238", () => {
  it.each(RFC_6238_VECTORS)(
    "genera el código SHA1 de 8 dígitos para t=$seconds",
    ({ seconds, sha1 }) => {
      expect(
        generateTotp(RFC_SECRET_BASE32, {
          timestampMs: seconds * 1000,
          digits: 8,
        }),
      ).toBe(sha1);
    },
  );

  it("genera el código de 6 dígitos para los tiempos exigidos (59 y 1111111109)", () => {
    expect(
      generateTotp(RFC_SECRET_BASE32, { timestampMs: 59_000, digits: 6 }),
    ).toBe("287082");
    expect(
      generateTotp(RFC_SECRET_BASE32, {
        timestampMs: 1_111_111_109_000,
        digits: 6,
      }),
    ).toBe("081804");
  });

  it("usa 6 dígitos, 30 s y SHA1 por defecto", () => {
    const code = generateTotp(RFC_SECRET_BASE32, {
      timestampMs: 59_000,
    });
    expect(code).toBe("287082");
    expect(code).toHaveLength(6);
  });

  it("verifica el código del paso actual y tolera ±1 paso", () => {
    const timestampMs = 1_111_111_109_000;
    const code = generateTotp(RFC_SECRET_BASE32, { timestampMs });

    expect(verifyTotp(RFC_SECRET_BASE32, code, { timestampMs })).toBe(true);
    expect(
      verifyTotp(RFC_SECRET_BASE32, code, {
        timestampMs: timestampMs + 30_000,
      }),
    ).toBe(true);
    expect(
      verifyTotp(RFC_SECRET_BASE32, code, {
        timestampMs: timestampMs - 30_000,
      }),
    ).toBe(true);
  });

  it("rechaza códigos fuera de la ventana de ±1 paso", () => {
    const timestampMs = 1_111_111_109_000;
    const code = generateTotp(RFC_SECRET_BASE32, { timestampMs });

    expect(
      verifyTotp(RFC_SECRET_BASE32, code, {
        timestampMs: timestampMs + 90_000,
      }),
    ).toBe(false);
    expect(
      verifyTotp(RFC_SECRET_BASE32, code, {
        timestampMs: timestampMs - 90_000,
      }),
    ).toBe(false);
  });

  it("rechaza códigos con formato inválido o longitud distinta", () => {
    expect(verifyTotp(RFC_SECRET_BASE32, "abc123", {})).toBe(false);
    expect(verifyTotp(RFC_SECRET_BASE32, "12345", {})).toBe(false);
    expect(verifyTotp(RFC_SECRET_BASE32, "", {})).toBe(false);
  });

  it("acepta el código con espacios (normalización de entrada)", () => {
    const timestampMs = 59_000;
    const code = generateTotp(RFC_SECRET_BASE32, { timestampMs });
    const spaced = `${code.slice(0, 3)} ${code.slice(3)}`;
    expect(verifyTotp(RFC_SECRET_BASE32, spaced, { timestampMs })).toBe(true);
  });

  it("genera secretos base32 de 160 bits", () => {
    const secret = generateTotpSecret();
    expect(secret).toMatch(/^[A-Z2-7]+$/);
    expect(secret).toHaveLength(32);
    expect(base32Decode(secret)).toHaveLength(20);
    expect(generateTotpSecret()).not.toBe(secret);
  });

  it("construye la URL otpauth:// con emisor, cuenta y parámetros", () => {
    const url = buildOtpAuthUrl({
      issuer: "CalculaCO",
      accountName: "admin@calculaco.local",
      secret: RFC_SECRET_BASE32,
    });

    expect(url.startsWith("otpauth://totp/CalculaCO:admin%40calculaco.local?")).toBe(
      true,
    );
    const parsed = new URL(url);
    expect(parsed.protocol).toBe("otpauth:");
    expect(parsed.searchParams.get("secret")).toBe(RFC_SECRET_BASE32);
    expect(parsed.searchParams.get("issuer")).toBe("CalculaCO");
    expect(parsed.searchParams.get("algorithm")).toBe("SHA1");
    expect(parsed.searchParams.get("digits")).toBe("6");
    expect(parsed.searchParams.get("period")).toBe("30");
  });
});

describe("utilidades de códigos", () => {
  it("detecta códigos TOTP de 6 a 8 dígitos", () => {
    expect(isTotpCode("123456")).toBe(true);
    expect(isTotpCode("12345678")).toBe(true);
    expect(isTotpCode("12345")).toBe(false);
    expect(isTotpCode("ABCDEF")).toBe(false);
  });

  it("formatea y normaliza códigos de recuperación", () => {
    expect(formatRecoveryCode("ABCDEFGHIJ")).toBe("ABCDE-FGHIJ");
    expect(normalizeRecoveryCode("abcde-fghij")).toBe("ABCDEFGHIJ");
    expect(normalizeRecoveryCode("ABCDE FGHIJ")).toBe("ABCDEFGHIJ");
    // Caracteres fuera del alfabeto base32 (0, 1, 8, 9) se descartan.
    expect(normalizeRecoveryCode("AB0CD-EF1GH")).toBe("ABCDEFGH");
  });
});
