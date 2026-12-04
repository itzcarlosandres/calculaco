import { describe, expect, it } from "vitest";

import {
  buildSitemapEntries,
  MAX_SITEMAP_URLS,
  type SitemapBuildInput,
} from "@/lib/seo/sitemap";
import {
  absoluteUrl,
  getSiteUrl,
  isExcludedPath,
  joinSiteUrl,
  normalizePathname,
} from "@/lib/seo/urls";

/**
 * QA de la normalización de URLs y de la construcción del sitemap.
 *
 * Complementa los specs e2e (`seo.spec.ts`), que comprueban el XML servido:
 * aquí se fijan las reglas puras (sin barra final, sin query string, sin
 * duplicados, sin rutas de panel) para que un cambio en `lib/seo` no introduzca
 * dos representaciones de la misma página en el sitemap.
 */

const BASE = "https://calculaco.co";

function buildInput(overrides: Partial<SitemapBuildInput> = {}): SitemapBuildInput {
  return {
    baseUrl: BASE,
    categories: [{ slug: "laboral", updatedAt: new Date("2026-01-02T00:00:00Z") }],
    calculators: [
      {
        slug: "iva",
        categorySlug: "tributaria",
        updatedAt: new Date("2026-02-03T00:00:00Z"),
        publishedAt: new Date("2026-01-15T00:00:00Z"),
      },
    ],
    articles: [
      {
        slug: "guia-iva",
        updatedAt: new Date("2026-03-04T00:00:00Z"),
        publishedAt: null,
      },
    ],
    pages: [
      {
        slug: "privacidad",
        updatedAt: new Date("2026-01-05T00:00:00Z"),
        publishedAt: new Date("2026-01-01T00:00:00Z"),
        noindex: false,
      },
      {
        slug: "borrador-interno",
        updatedAt: new Date("2026-01-06T00:00:00Z"),
        publishedAt: null,
        noindex: true,
      },
    ],
    ...overrides,
  };
}

function urlsOf(entries: ReturnType<typeof buildSitemapEntries>): string[] {
  return entries.map((entry) => entry.url);
}

describe("normalizePathname", () => {
  it("garantiza una barra inicial y quita la final", () => {
    expect(normalizePathname("calculadoras/iva")).toBe("/calculadoras/iva");
    expect(normalizePathname("/calculadoras/iva/")).toBe("/calculadoras/iva");
    expect(normalizePathname("//calculadoras///iva//")).toBe("/calculadoras/iva");
  });

  it("conserva la raíz como «/»", () => {
    expect(normalizePathname("/")).toBe("/");
    expect(normalizePathname("")).toBe("/");
    expect(normalizePathname("///")).toBe("/");
  });

  it("descarta query string y hash", () => {
    expect(normalizePathname("/buscar?q=iva")).toBe("/buscar");
    expect(normalizePathname("/calculadoras/iva#formula")).toBe(
      "/calculadoras/iva",
    );
  });

  it("si recibe una URL absoluta conserva solo el pathname", () => {
    expect(normalizePathname("https://calculaco.co/calculadoras/iva?x=1")).toBe(
      "/calculadoras/iva",
    );
  });

  it("no altera mayúsculas (las rutas de Next son sensibles)", () => {
    expect(normalizePathname("/Paginas/Privacidad")).toBe("/Paginas/Privacidad");
  });
});

describe("joinSiteUrl y absoluteUrl", () => {
  it("une origen y ruta sin duplicar barras", () => {
    expect(joinSiteUrl(`${BASE}/`, "/calculadoras")).toBe(
      `${BASE}/calculadoras`,
    );
    expect(joinSiteUrl(BASE, "calculadoras/")).toBe(`${BASE}/calculadoras`);
  });

  it("la raíz conserva la barra final", () => {
    expect(joinSiteUrl(BASE, "/")).toBe(`${BASE}/`);
  });

  it("absoluteUrl construye URLs absolutas a partir de rutas internas", () => {
    // Usa el origen configurado (`NEXT_PUBLIC_SITE_URL`), nunca un dominio fijo.
    expect(absoluteUrl("/blog/guia")).toBe(`${getSiteUrl()}/blog/guia`);
    expect(absoluteUrl("/blog/guia")).toMatch(/^https?:\/\//);
    expect(absoluteUrl("https://otro.example/x")).toBe("https://otro.example/x");
    expect(absoluteUrl("")).toBe(`${getSiteUrl()}/`);
  });

  it("getSiteUrl no termina en barra", () => {
    expect(getSiteUrl().endsWith("/")).toBe(false);
  });
});

describe("isExcludedPath", () => {
  it("excluye panel, API, autenticación, búsqueda y archivos de sistema", () => {
    for (const path of [
      "/admin",
      "/admin/usuarios",
      "/api/health",
      "/login",
      "/login/2fa",
      "/recuperar-contrasena",
      "/buscar",
      "/sitemap.xml",
      "/robots.txt",
      "/_next/static/chunk.js",
      "/storage/media/x.png",
    ]) {
      expect(isExcludedPath(path), `${path} debería excluirse`).toBe(true);
    }
  });

  it("no excluye contenido público", () => {
    for (const path of [
      "/",
      "/calculadoras",
      "/calculadoras/tributaria/iva",
      "/blog/guia-iva",
      "/paginas/privacidad",
      "/contacto",
    ]) {
      expect(isExcludedPath(path), `${path} no debería excluirse`).toBe(false);
    }
  });

  it("normaliza antes de comparar (query y barra final)", () => {
    expect(isExcludedPath("/admin/usuarios/")).toBe(true);
    expect(isExcludedPath("/buscar?q=iva")).toBe(true);
  });
});

describe("buildSitemapEntries", () => {
  it("genera URLs absolutas, sin duplicados y con la raíz correcta", () => {
    const entries = buildSitemapEntries(buildInput());
    const urls = urlsOf(entries);

    expect(urls).toContain(`${BASE}/`);
    for (const url of urls) {
      expect(url).toMatch(/^https:\/\/calculaco\.co/);
      expect(url.endsWith("//")).toBe(false);
    }
    expect(new Set(urls).size).toBe(urls.length);
  });

  it("incluye categorías, calculadoras, artículos y páginas indexables", () => {
    const urls = urlsOf(buildSitemapEntries(buildInput()));

    expect(urls).toContain(`${BASE}/calculadoras/laboral`);
    expect(urls).toContain(`${BASE}/calculadoras/tributaria/iva`);
    expect(urls).toContain(`${BASE}/blog/guia-iva`);
    expect(urls).toContain(`${BASE}/paginas/privacidad`);
  });

  it("excluye páginas con noindex y rutas prohibidas", () => {
    const urls = urlsOf(buildSitemapEntries(buildInput()));

    expect(urls).not.toContain(`${BASE}/paginas/borrador-interno`);
    expect(urls.some((url) => url.includes("/admin"))).toBe(false);
    expect(urls.some((url) => url.includes("/buscar"))).toBe(false);
  });

  it("deduplica entradas repetidas (misma calculadora dos veces)", () => {
    const input = buildInput();
    const duplicated = buildSitemapEntries({
      ...input,
      calculators: [...input.calculators, ...input.calculators],
    });
    const urls = urlsOf(duplicated);

    expect(urls.filter((url) => url.endsWith("/calculadoras/tributaria/iva"))).toHaveLength(1);
  });

  it("las prioridades quedan dentro de 0..1 y usan la frecuencia pedida", () => {
    const entries = buildSitemapEntries(buildInput());
    const home = entries.find((entry) => entry.url === `${BASE}/`);

    expect(home?.priority).toBe(1);
    expect(home?.changeFrequency).toBe("weekly");
    for (const entry of entries) {
      expect(entry.priority).toBeGreaterThanOrEqual(0);
      expect(entry.priority).toBeLessThanOrEqual(1);
    }
  });

  it("aplica los ajustes de SEOSetting (noindex, prioridad y frecuencia)", () => {
    const entries = buildSitemapEntries(
      buildInput({
        seoOverrides: [
          { scope: "/blog/guia-iva", noindex: true },
          { scope: "/calculadoras/tributaria/iva", priority: 0.95, changeFrequency: "daily" },
        ],
      }),
    );
    const urls = urlsOf(entries);
    const iva = entries.find((entry) =>
      entry.url.endsWith("/calculadoras/tributaria/iva"),
    );

    expect(urls).not.toContain(`${BASE}/blog/guia-iva`);
    expect(iva?.priority).toBe(1); // 0.95 redondeado a 1 decimal
    expect(iva?.changeFrequency).toBe("daily");
  });

  it("usa la fecha más reciente entre updatedAt y publishedAt", () => {
    const entries = buildSitemapEntries(buildInput());
    const iva = entries.find((entry) =>
      entry.url.endsWith("/calculadoras/tributaria/iva"),
    );

    expect(iva?.lastModified).toBeInstanceOf(Date);
    expect((iva?.lastModified as Date).toISOString()).toBe(
      "2026-02-03T00:00:00.000Z",
    );
  });

  it("respeta el límite de URLs (y el máximo del protocolo)", () => {
    const entries = buildSitemapEntries(buildInput(), { maxUrls: 3 });
    expect(entries).toHaveLength(3);
    expect(MAX_SITEMAP_URLS).toBeLessThanOrEqual(50_000);
  });

  it("no genera URLs relativas para una base con barra final", () => {
    const entries = buildSitemapEntries(buildInput({ baseUrl: `${BASE}/` }));
    for (const url of urlsOf(entries)) {
      expect(url.startsWith(`${BASE}/`)).toBe(true);
      expect(url).not.toContain("//calculadoras");
    }
  });
});
