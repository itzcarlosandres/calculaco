import { describe, expect, it } from "vitest";

import {
  MAX_REDIRECT_HOPS,
  buildRedirectMap,
  createRedirectStore,
  isReservedRedirectPath,
  normalizeRedirectPath,
  resolveRedirect,
} from "@/lib/seo/redirects";

const rows = [
  { fromPath: "/promo", toPath: "/calculadoras", type: "PERMANENT_301" },
  { fromPath: "/viejo", toPath: "/nuevo", type: "TEMPORARY_302" },
];

describe("normalización de rutas de redirección", () => {
  it("descarta query, hash, dobles barras y barra final", () => {
    expect(normalizeRedirectPath("/promo//oferta/?utm=1#top")).toBe(
      "/promo/oferta",
    );
    expect(normalizeRedirectPath("/promo/")).toBe("/promo");
    expect(normalizeRedirectPath("/")).toBe("/");
  });

  it("rechaza destinos externos, protocol-relative y controles", () => {
    expect(normalizeRedirectPath("https://example.com/x")).toBeNull();
    expect(normalizeRedirectPath("//example.com/x")).toBeNull();
    expect(normalizeRedirectPath("mailto:a@b.co")).toBeNull();
    expect(normalizeRedirectPath("/ruta con espacio")).toBeNull();
    expect(normalizeRedirectPath("")).toBeNull();
    expect(normalizeRedirectPath(null)).toBeNull();
  });

  it("protege rutas reservadas", () => {
    expect(isReservedRedirectPath("/admin/usuarios")).toBe(true);
    expect(isReservedRedirectPath("/api/health")).toBe(true);
    expect(isReservedRedirectPath("/_next/static/x")).toBe(true);
    expect(isReservedRedirectPath("/calculadoras")).toBe(false);
  });
});

describe("construcción del mapa de redirecciones", () => {
  it("convierte filas válidas y descarta orígenes iguales o reservados", () => {
    const map = buildRedirectMap([
      ...rows,
      { fromPath: "/igual", toPath: "/igual/", type: "PERMANENT_301" },
      { fromPath: "/admin/viejo", toPath: "/admin/nuevo", type: "PERMANENT_301" },
      { fromPath: "/", toPath: "/home", type: "PERMANENT_301" },
      { fromPath: "/externo", toPath: "https://example.com", type: "PERMANENT_301" },
    ]);

    expect(map.get("/promo")).toEqual({
      fromPath: "/promo",
      toPath: "/calculadoras",
      statusCode: 301,
    });
    expect(map.get("/viejo")?.statusCode).toBe(302);
    expect(map.has("/igual")).toBe(false);
    expect(map.has("/admin/viejo")).toBe(false);
    expect(map.has("/")).toBe(false);
    expect(map.has("/externo")).toBe(false);
  });

  it("la primera fila gana si dos orígenes normalizan igual", () => {
    const map = buildRedirectMap([
      { fromPath: "/a", toPath: "/primero", type: "PERMANENT_301" },
      { fromPath: "/a/", toPath: "/segundo", type: "PERMANENT_301" },
    ]);
    expect(map.get("/a")?.toPath).toBe("/primero");
  });
});

describe("resolución anti-bucle", () => {
  const map = buildRedirectMap([
    { fromPath: "/uno", toPath: "/dos", type: "PERMANENT_301" },
    { fromPath: "/dos", toPath: "/tres", type: "PERMANENT_301" },
    { fromPath: "/tres", toPath: "/final", type: "PERMANENT_301" },
    { fromPath: "/larga1", toPath: "/larga2", type: "PERMANENT_301" },
    { fromPath: "/larga2", toPath: "/larga3", type: "PERMANENT_301" },
    { fromPath: "/larga3", toPath: "/larga4", type: "PERMANENT_301" },
    { fromPath: "/larga4", toPath: "/larga5", type: "PERMANENT_301" },
    { fromPath: "/loop-a", toPath: "/loop-b", type: "PERMANENT_301" },
    { fromPath: "/loop-b", toPath: "/loop-a", type: "PERMANENT_301" },
    { fromPath: "/mismo", toPath: "/mismo", type: "PERMANENT_301" },
    { fromPath: "/viejo", toPath: "/nuevo", type: "TEMPORARY_302" },
  ]);

  it("resuelve un salto simple con su código", () => {
    expect(resolveRedirect("/viejo?utm=1", map)).toEqual({
      destination: "/nuevo",
      statusCode: 302,
      hops: 1,
    });
  });

  it("sigue cadenas de hasta el máximo de saltos", () => {
    expect(resolveRedirect("/uno", map)).toEqual({
      destination: "/final",
      statusCode: 301,
      hops: MAX_REDIRECT_HOPS,
    });
  });

  it("corta cadenas más largas que el máximo", () => {
    expect(resolveRedirect("/larga1", map)).toBeNull();
  });

  it("detecta ciclos", () => {
    expect(resolveRedirect("/loop-a", map)).toBeNull();
  });

  it("no redirige rutas reservadas ni rutas sin regla", () => {
    expect(resolveRedirect("/admin/usuarios", map)).toBeNull();
    expect(resolveRedirect("/sin-regla", map)).toBeNull();
  });
});

describe("almacén con caché", () => {
  it("cachea la lectura durante el TTL y permite invalidar", async () => {
    let calls = 0;
    let now = 1_000;
    const store = createRedirectStore(
      async () => {
        calls += 1;
        return rows;
      },
      { ttlMs: 60_000, now: () => now },
    );

    await store.getMap();
    await store.getMap();
    expect(calls).toBe(1);

    now += 60_001;
    await store.getMap();
    expect(calls).toBe(2);

    store.invalidate();
    await store.getMap();
    expect(calls).toBe(3);
  });

  it("si la carga falla devuelve vacío y sigue sirviendo el último mapa bueno", async () => {
    let calls = 0;
    let now = 1_000;
    let fail = false;
    const store = createRedirectStore(
      async () => {
        calls += 1;
        if (fail) throw new Error("base de datos caída");
        return rows;
      },
      { ttlMs: 1_000, failureTtlMs: 5_000, now: () => now },
    );

    const first = await store.getMap();
    expect(first.has("/promo")).toBe(true);

    fail = true;
    now += 2_000;
    const failed = await store.getMap();
    // stale-on-error: conserva el mapa anterior.
    expect(failed.has("/promo")).toBe(true);
    expect(calls).toBe(2);

    // No reintenta antes del TTL de fallo.
    await store.getMap();
    expect(calls).toBe(2);

    now += 6_000;
    await store.getMap();
    expect(calls).toBe(3);
  });
});
