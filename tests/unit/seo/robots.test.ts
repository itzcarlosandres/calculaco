import { describe, expect, it } from "vitest";

import {
  buildRobotsConfig,
  REQUIRED_ROBOTS_DISALLOW,
  sanitizeDisallowList,
} from "@/lib/seo/robots";

describe("sanitizeDisallowList", () => {
  it("acepta arreglo y texto separado por líneas o comas", () => {
    expect(sanitizeDisallowList(["/admin", "/api", "/admin", "sin-barra"])).toEqual(
      ["/admin", "/api"],
    );
    expect(sanitizeDisallowList("/interno\n/otro, /tercero")).toEqual([
      "/interno",
      "/otro",
      "/tercero",
    ]);
  });

  it("descarta valores que desindexarían todo el sitio o inyectarían reglas", () => {
    expect(sanitizeDisallowList(["/", "https://example.com", "//externo", "/a b", 42])).toEqual(
      [],
    );
    expect(sanitizeDisallowList(null)).toEqual([]);
    expect(sanitizeDisallowList({})).toEqual([]);
  });

  it("acepta comodines de robots.txt", () => {
    expect(sanitizeDisallowList(["/buscar/*", "/*.pdf$"])).toEqual([
      "/buscar/*",
      "/*.pdf$",
    ]);
  });
});

describe("buildRobotsConfig", () => {
  const baseUrl = "https://calculaco.co";

  it("en producción bloquea rutas obligatorias y declara sitemap absoluto", () => {
    const robots = buildRobotsConfig({
      baseUrl,
      isProduction: true,
      configuredDisallow: ["/interno"],
    });

    expect(robots.sitemap).toBe(`${baseUrl}/sitemap.xml`);
    expect(robots.rules).toMatchObject({
      userAgent: "*",
      allow: "/",
      disallow: [...REQUIRED_ROBOTS_DISALLOW, "/interno"],
    });
    const disallow = (robots.rules as { disallow: string[] }).disallow;
    for (const required of [
      "/admin",
      "/api",
      "/buscar",
      "/login",
      "/recuperar-contrasena",
    ]) {
      expect(disallow).toContain(required);
    }
  });

  it("no duplica reglas obligatorias si la configuración las repite", () => {
    const robots = buildRobotsConfig({
      baseUrl: `${baseUrl}/`,
      isProduction: true,
      configuredDisallow: ["/admin", "/api"],
    });
    const disallow = (robots.rules as { disallow: string[] }).disallow;
    expect(disallow.filter((rule) => rule === "/admin")).toHaveLength(1);
    expect(robots.sitemap).toBe(`${baseUrl}/sitemap.xml`);
  });

  it("en entornos no productivos desindexa todo y no publica sitemap", () => {
    const robots = buildRobotsConfig({
      baseUrl,
      isProduction: false,
      configuredDisallow: ["/interno"],
    });

    expect(robots).toEqual({
      rules: { userAgent: "*", disallow: "/" },
    });
    expect(robots.sitemap).toBeUndefined();
  });
});
