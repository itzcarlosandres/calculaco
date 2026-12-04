import { describe, expect, it } from "vitest";

import { PasswordPolicyError } from "@/lib/auth/errors";
import {
  assertPasswordPolicy,
  createPasswordPolicySchema,
  evaluatePasswordPolicy,
  passwordPolicySchema,
  PASSWORD_POLICY_DESCRIPTION,
} from "@/lib/auth/password-policy";
import { createResetPasswordFormSchema } from "@/features/auth/schemas";

/**
 * Política de contraseñas: mínimo 12 caracteres y distinta del correo.
 * Es la validación que cuenta en el servidor (`confirmPasswordReset`).
 */
describe("evaluatePasswordPolicy", () => {
  it("acepta una contraseña de 12 caracteres distinta del correo", () => {
    expect(
      evaluatePasswordPolicy("ClaveSegura-2026!", "admin@calculaco.local"),
    ).toEqual({ ok: true, issues: [] });
  });

  it("rechaza contraseñas de 11 caracteres", () => {
    const result = evaluatePasswordPolicy("ClaveSegura", "admin@calculaco.local");

    expect(result.ok).toBe(false);
    expect(result.issues.join(" ")).toMatch(/12 caracteres/);
  });

  it("rechaza la contraseña igual al correo (sin distinguir mayúsculas ni espacios)", () => {
    const result = evaluatePasswordPolicy(
      "  Admin@CalculaCO.local  ",
      "admin@calculaco.local",
    );

    expect(result.ok).toBe(false);
    expect(result.issues.join(" ")).toMatch(/igual al correo/i);
  });

  it("rechaza contraseñas compuestas solo de espacios", () => {
    const result = evaluatePasswordPolicy("            ", "admin@calculaco.local");

    expect(result.ok).toBe(false);
    expect(result.issues.join(" ")).toMatch(/solo espacios|vacía/i);
  });

  it("rechaza contraseñas que superan el máximo", () => {
    const result = evaluatePasswordPolicy("a".repeat(129));

    expect(result.ok).toBe(false);
    expect(result.issues.join(" ")).toMatch(/128/);
  });

  it("sin correo solo aplican las reglas de longitud", () => {
    expect(evaluatePasswordPolicy("cualquier-clave-larga").ok).toBe(true);
  });

  it("expone una descripción legible para la UI", () => {
    expect(PASSWORD_POLICY_DESCRIPTION).toMatch(/12 caracteres/);
  });
});

describe("passwordPolicySchema (Zod)", () => {
  it("valida longitudes", () => {
    expect(passwordPolicySchema.safeParse("corta").success).toBe(false);
    expect(passwordPolicySchema.safeParse("ClaveSegura-2026!").success).toBe(
      true,
    );
    expect(passwordPolicySchema.safeParse("a".repeat(129)).success).toBe(false);
  });

  it("createPasswordPolicySchema exige que la contraseña no sea el correo", () => {
    const schema = createPasswordPolicySchema("admin@calculaco.local");

    expect(schema.safeParse("admin@calculaco.local").success).toBe(false);
    expect(schema.safeParse("OtraClaveSegura-2026").success).toBe(true);
  });
});

describe("assertPasswordPolicy", () => {
  it("no lanza con una contraseña válida", () => {
    expect(() => assertPasswordPolicy("ClaveSegura-2026!")).not.toThrow();
  });

  it("lanza PasswordPolicyError con todos los problemas", () => {
    try {
      assertPasswordPolicy("corta", "corta@calculaco.local");
      expect.unreachable("debió lanzar");
    } catch (error) {
      expect(error).toBeInstanceOf(PasswordPolicyError);
      expect((error as PasswordPolicyError).issues.length).toBeGreaterThan(0);
    }
  });
});

describe("createResetPasswordFormSchema", () => {
  const schema = createResetPasswordFormSchema("admin@calculaco.local");

  it("acepta contraseña válida y confirmación igual", () => {
    const result = schema.safeParse({
      password: "ClaveSegura-2026!",
      confirmPassword: "ClaveSegura-2026!",
    });

    expect(result.success).toBe(true);
  });

  it("rechaza confirmaciones distintas", () => {
    const result = schema.safeParse({
      password: "ClaveSegura-2026!",
      confirmPassword: "ClaveSegura-2027!",
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(
        result.error.issues.some((issue) =>
          issue.message.includes("no coinciden"),
        ),
      ).toBe(true);
    }
  });

  it("rechaza contraseña débil o igual al correo", () => {
    expect(
      schema.safeParse({ password: "corta", confirmPassword: "corta" }).success,
    ).toBe(false);
    expect(
      schema.safeParse({
        password: "admin@calculaco.local",
        confirmPassword: "admin@calculaco.local",
      }).success,
    ).toBe(false);
  });
});
