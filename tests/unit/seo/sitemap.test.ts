import { describe, expect, it } from "vitest";

import {
  buildSitemapEntries,
  MAX_SITEMAP_URLS,
  type SitemapBuildInput,
} from "@/lib/seo/sitemap";

const baseUrl = "https://calculaco.co";

const input: SitemapBuildInput = {
  baseUrl,
  categories: [
    { slug: "laboral", updatedAt: new Date("2026-01-05T10:00:00.000Z") },
  ],
  calculators: [
    {
      slug: "prima-de-servicios",
      categorySlug: "laboral",
      updatedAt: new Date("2026-01-01T10:00:00.000Z"),
      publishedAt: new Date("2026-01-08T10:00:00.000Z"),
    },
  ],
  articles: [
    {
      slug: "como-leer-una-liquidacion",
      updatedAt: new Date("2026-01-02T10:00:00.000Z"),
      publishedAt: new Date("2026-01-03T10:00:00.000Z"),
    },
  ],
  pages: [
    {
      slug: "privacidad",
      updatedAt: new Date("2026-01-04T10:00:00.000Z"),
      publishedAt: null,
      noindex: false,
    },
    {
      slug: "borrador-interno",
      updatedAt: new Date("2026-01-04T10:00:00.000Z"),
      publishedAt: null,
      noindex: true,
    },
  ],
  seoOverrides: [
    {
      scope: "/",
      priority: 1,
      changeFrequency: "weekly",
    },
  ],
};

function urlsOf(entries: ReturnType<typeof buildSitemapEntries>): string[] {
  return entries.map((entry) => entry.url);
}

describe("buildSitemapEntries", () => {
  it("incluye rutas estáticas, categorías, calculadoras, artículos y páginas", () => {
    const entries = buildSitemapEntries(input);
    const urls = urlsOf(entries);

    expect(urls).toEqual(
      expect.arrayContaining([
        `${baseUrl}/`,
        `${baseUrl}/calculadoras`,
        `${baseUrl}/categorias`,
        `${baseUrl}/blog`,
        `${baseUrl}/guias`,
        `${baseUrl}/contacto`,
        `${baseUrl}/calculadoras/laboral`,
        `${baseUrl}/calculadoras/laboral/prima-de-servicios`,
        `${baseUrl}/blog/como-leer-una-liquidacion`,
        `${baseUrl}/paginas/privacidad`,
      ]),
    );
  });

  it("excluye páginas noindex y no duplica URLs", () => {
    const entries = buildSitemapEntries(input);
    const urls = urlsOf(entries);

    expect(urls).not.toContain(`${baseUrl}/paginas/borrador-interno`);
    expect(new Set(urls).size).toBe(urls.length);
  });

  it("respeta SEOSetting.noindex por ruta", () => {
    const entries = buildSitemapEntries({
      ...input,
      seoOverrides: [
        { scope: "/calculadoras/laboral/prima-de-servicios", noindex: true },
      ],
    });

    expect(urlsOf(entries)).not.toContain(
      `${baseUrl}/calculadoras/laboral/prima-de-servicios`,
    );
  });

  it("aplica prioridad y frecuencia por ruta desde SEOSetting", () => {
    const entries = buildSitemapEntries({
      ...input,
      seoOverrides: [
        { scope: "/calculadoras/laboral", priority: 0.4, changeFrequency: "daily" },
      ],
    });

    const category = entries.find(
      (entry) => entry.url === `${baseUrl}/calculadoras/laboral`,
    );
    expect(category?.priority).toBe(0.4);
    expect(category?.changeFrequency).toBe("daily");
    // La home conserva su prioridad máxima.
    const home = entries.find((entry) => entry.url === `${baseUrl}/`);
    expect(home?.priority).toBe(1);
  });

  it("usa la fecha real más reciente entre updatedAt y publishedAt", () => {
    const entries = buildSitemapEntries(input);
    const calculator = entries.find(
      (entry) => entry.url === `${baseUrl}/calculadoras/laboral/prima-de-servicios`,
    );
    expect(calculator?.lastModified).toEqual(
      new Date("2026-01-08T10:00:00.000Z"),
    );

    const category = entries.find(
      (entry) => entry.url === `${baseUrl}/calculadoras/laboral`,
    );
    expect(category?.lastModified).toEqual(
      new Date("2026-01-05T10:00:00.000Z"),
    );
  });

  it("nunca incluye rutas de panel, API o búsqueda", () => {
    const urls = urlsOf(buildSitemapEntries(input));
    for (const url of urls) {
      expect(url).not.toMatch(/\/(admin|api|login|buscar)(\/|$)/);
    }
  });

  it("recorta al límite configurado (prueba con límite pequeño)", () => {
    const entries = buildSitemapEntries(input, { maxUrls: 3 });
    expect(entries).toHaveLength(3);
    expect(MAX_SITEMAP_URLS).toBe(45_000);
  });

  it("usa las prioridades razonables por defecto", () => {
    const entries = buildSitemapEntries({ ...input, seoOverrides: [] });
    const byUrl = new Map(entries.map((entry) => [entry.url, entry.priority]));

    expect(byUrl.get(`${baseUrl}/`)).toBe(1);
    expect(byUrl.get(`${baseUrl}/calculadoras`)).toBe(0.9);
    expect(byUrl.get(`${baseUrl}/calculadoras/laboral`)).toBe(0.8);
    expect(byUrl.get(`${baseUrl}/blog`)).toBe(0.8);
    expect(byUrl.get(`${baseUrl}/paginas/privacidad`)).toBe(0.5);
  });
});
