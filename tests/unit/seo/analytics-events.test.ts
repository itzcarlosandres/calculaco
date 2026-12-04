import { describe, expect, it } from "vitest";

import {
  containsSensitiveField,
  normalizeAnalyticsPath,
  normalizeSearchTerm,
  parseAnalyticsPayload,
} from "@/features/analytics/events";

describe("allowlist de eventos de analítica", () => {
  it("acepta un evento de calculadora válido", () => {
    const result = parseAnalyticsPayload({
      kind: "calculator_run",
      calculatorSlug: "prima-de-servicios",
      path: "/calculadoras/laboral/prima-de-servicios",
      outcome: "ok",
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data).toEqual({
        kind: "calculator_run",
        calculatorSlug: "prima-de-servicios",
        path: "/calculadoras/laboral/prima-de-servicios",
        outcome: "ok",
      });
    }
  });

  it("normaliza el término de búsqueda y elimina query params de la ruta", () => {
    const result = parseAnalyticsPayload({
      kind: "search",
      searchTerm: "  SALARIO   mínimo ",
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.searchTerm).toBe("salario mínimo");
    }
    // `/buscar` es una ruta reservada: la analítica no la observa.
    expect(normalizeAnalyticsPath("/buscar?q=salario")).toBeNull();
  });

  it("rechaza payloads con importes o salarios (campo extra)", () => {
    const result = parseAnalyticsPayload({
      kind: "calculator_run",
      calculatorSlug: "salario-neto",
      salario: 2500000,
    });

    expect(result).toEqual({ ok: false, reason: "sensitive_data" });
  });

  it("rechaza campos sensibles anidados", () => {
    const result = parseAnalyticsPayload({
      kind: "page_view",
      path: "/",
      metadata: { ingresoMensual: 5000000 },
    });

    expect(result).toEqual({ ok: false, reason: "sensitive_data" });
  });

  it("rechaza claves prohibidas aunque el payload no las use", () => {
    for (const key of ["monto", "deuda", "amount", "resultado", "value"]) {
      expect(containsSensitiveField({ kind: "page_view", [key]: 1 })).toBe(true);
    }
    expect(containsSensitiveField({ kind: "page_view", path: "/" })).toBe(false);
  });

  it("rechaza campos desconocidos que no son sensibles como payload inválido", () => {
    const result = parseAnalyticsPayload({
      kind: "page_view",
      path: "/",
      foo: "bar",
    });

    expect(result).toEqual({ ok: false, reason: "invalid_payload" });
  });

  it("exige slug en eventos de calculadora y término en búsquedas", () => {
    expect(
      parseAnalyticsPayload({ kind: "calculator_run" }).ok,
    ).toBe(false);
    expect(
      parseAnalyticsPayload({ kind: "search", searchTerm: "   " }).ok,
    ).toBe(false);
    expect(parseAnalyticsPayload({ kind: "page_view" }).ok).toBe(false);
    expect(
      parseAnalyticsPayload({ kind: "calculator_run", calculatorSlug: "Mal Slug" })
        .ok,
    ).toBe(false);
  });

  it("rechaza tipos de evento fuera de la allowlist", () => {
    expect(
      parseAnalyticsPayload({ kind: "purchase", path: "/" }),
    ).toEqual({ ok: false, reason: "invalid_payload" });
  });

  it("rechaza rutas externas, admin y API", () => {
    for (const path of [
      "https://evil.example/x",
      "//evil.example/x",
      "/admin/usuarios",
      "/api/health",
      "/login",
    ]) {
      expect(
        parseAnalyticsPayload({ kind: "page_view", path }).ok,
      ).toBe(false);
    }
  });
});

describe("normalización", () => {
  it("normaliza rutas internas", () => {
    expect(normalizeAnalyticsPath("/calculadoras//laboral/?utm=1")).toBe(
      "/calculadoras/laboral",
    );
    // Protocol-relative: no es una ruta interna.
    expect(normalizeAnalyticsPath("//evil.example/x")).toBeNull();
    // La ruta debe ser absoluta interna (como la entrega el router de Next).
    expect(normalizeAnalyticsPath("calculadoras")).toBeNull();
    expect(normalizeAnalyticsPath("")).toBeNull();
  });

  it("normaliza términos de búsqueda sin caracteres de control", () => {
    expect(normalizeSearchTerm("  Horas\u0000  Extras ")).toBe("horas extras");
    expect(normalizeSearchTerm("<script>")).toBe("script");
    expect(normalizeSearchTerm("   ")).toBe("");
  });
});
