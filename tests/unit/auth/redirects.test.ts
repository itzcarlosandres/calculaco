import { describe, expect, it } from "vitest";

import { loginUrlFor, safeNextPath } from "@/lib/auth/redirects";

/**
 * Redirecciones seguras: el parámetro `next` de `/login?next=...` lo controla el
 * usuario, por lo que nunca puede producir un open redirect ni un bucle.
 */
describe("safeNextPath", () => {
  it("conserva rutas internas válidas", () => {
    expect(safeNextPath("/admin")).toBe("/admin");
    expect(safeNextPath("/admin/calculadoras?page=2")).toBe(
      "/admin/calculadoras?page=2",
    );
    expect(safeNextPath("/blog/articulo")).toBe("/blog/articulo");
  });

  it("cae al destino por defecto con valores no utilizables", () => {
    expect(safeNextPath(undefined)).toBe("/admin");
    expect(safeNextPath(null)).toBe("/admin");
    expect(safeNextPath("")).toBe("/admin");
    expect(safeNextPath(123)).toBe("/admin");
    expect(safeNextPath({ url: "/admin" })).toBe("/admin");
  });

  it("bloquea URLs absolutas y protocol-relative", () => {
    expect(safeNextPath("https://evil.example")).toBe("/admin");
    expect(safeNextPath("//evil.example/phish")).toBe("/admin");
    expect(safeNextPath("/\\evil.example")).toBe("/admin");
    expect(safeNextPath("javascript:alert(1)")).toBe("/admin");
  });

  it("bloquea saltos de línea (inyección de cabeceras)", () => {
    expect(safeNextPath("/admin\r\nSet-Cookie: x=1")).toBe("/admin");
    expect(safeNextPath("/admin\nnext")).toBe("/admin");
  });

  it("evita bucles hacia las pantallas de autenticación", () => {
    expect(safeNextPath("/login")).toBe("/admin");
    expect(safeNextPath("/login/2fa")).toBe("/admin");
    expect(safeNextPath("/recuperar-contrasena")).toBe("/admin");
    expect(
      safeNextPath("/restablecer-contrasena/token-abc"),
    ).toBe("/admin");
    expect(safeNextPath("/api/auth/session")).toBe("/admin");
  });

  it("respeta el fallback indicado", () => {
    expect(safeNextPath(undefined, "/")).toBe("/");
    expect(safeNextPath("https://evil.example", "/")).toBe("/");
  });
});

describe("loginUrlFor", () => {
  it("codifica el destino como parámetro next", () => {
    expect(loginUrlFor("/admin/calculadoras?page=2")).toBe(
      "/login?next=%2Fadmin%2Fcalculadoras%3Fpage%3D2",
    );
  });

  it("nunca produce un next externo", () => {
    expect(loginUrlFor("//evil.example")).toBe("/login?next=%2Fadmin");
  });
});
