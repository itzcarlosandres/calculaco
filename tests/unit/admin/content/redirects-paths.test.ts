import { describe, expect, it } from "vitest";

import {
  isExternalUrl,
  isInternalPath,
  isSelfRedirect,
  normalizeRedirectFrom,
  normalizeRedirectTo,
} from "@/features/admin/redirects/lib/paths";

describe("isExternalUrl", () => {
  it("detecta destinos externos", () => {
    expect(isExternalUrl("https://ejemplo.com")).toBe(true);
    expect(isExternalUrl("http://ejemplo.com/a")).toBe(true);
    expect(isExternalUrl("//ejemplo.com/a")).toBe(true);
    expect(isExternalUrl("mailto:hola@calculaco.co")).toBe(true);
    expect(isExternalUrl("javascript:alert(1)")).toBe(true);
    expect(isExternalUrl("/blog")).toBe(false);
  });
});

describe("normalizeRedirectFrom", () => {
  it("exige barra inicial", () => {
    expect(normalizeRedirectFrom("blog")).toBeNull();
    expect(normalizeRedirectFrom("/blog")).toBe("/blog");
  });

  it("quita la barra final y colapsa barras internas", () => {
    expect(normalizeRedirectFrom("/calculadoras/")).toBe("/calculadoras");
    expect(normalizeRedirectFrom("/calculadoras//laboral/")).toBe(
      "/calculadoras/laboral",
    );
  });

  it("rechaza rutas que empiezan por doble barra (parecen dominio externo)", () => {
    expect(normalizeRedirectFrom("//calculadoras/laboral")).toBeNull();
  });

  it("conserva la raíz", () => {
    expect(normalizeRedirectFrom("/")).toBe("/");
  });

  it("rechaza dominios externos, query y fragmentos", () => {
    expect(normalizeRedirectFrom("https://ejemplo.com/viejo")).toBeNull();
    expect(normalizeRedirectFrom("/blog?x=1")).toBeNull();
    expect(normalizeRedirectFrom("/blog#top")).toBeNull();
    expect(normalizeRedirectFrom("/blog/../admin")).toBeNull();
    expect(normalizeRedirectFrom("/con espacio")).toBeNull();
    expect(normalizeRedirectFrom("")).toBeNull();
  });
});

describe("normalizeRedirectTo", () => {
  it("admite rutas internas con query", () => {
    expect(normalizeRedirectTo("/blog")).toBe("/blog");
    expect(normalizeRedirectTo("/blog?page=2")).toBe("/blog?page=2");
  });

  it("rechaza destinos externos (no es un open redirect)", () => {
    expect(normalizeRedirectTo("https://ejemplo.com")).toBeNull();
    expect(normalizeRedirectTo("//ejemplo.com")).toBeNull();
    expect(normalizeRedirectTo("mailto:hola@calculaco.co")).toBeNull();
  });

  it("rechaza rutas relativas o con traversal", () => {
    expect(normalizeRedirectTo("blog")).toBeNull();
    expect(normalizeRedirectTo("/blog/../secreto")).toBeNull();
    expect(normalizeRedirectTo("/blog#top")).toBeNull();
  });
});

describe("isInternalPath", () => {
  it("valida rutas internas", () => {
    expect(isInternalPath("/")).toBe(true);
    expect(isInternalPath("/blog")).toBe(true);
    expect(isInternalPath("/blog?page=2")).toBe(false);
    expect(isInternalPath("/blog?page=2", { allowQuery: true })).toBe(true);
    expect(isInternalPath(" /blog ")).toBe(true);
    expect(isInternalPath("/a#b")).toBe(false);
  });
});

describe("isSelfRedirect", () => {
  it("detecta redirecciones al mismo destino", () => {
    expect(isSelfRedirect("/blog", "/blog")).toBe(true);
    expect(isSelfRedirect("/blog", "/blog/")).toBe(true);
    expect(isSelfRedirect("/blog", "/guias")).toBe(false);
  });
});
