import { expect, test } from "@playwright/test";

import { e2eEnv } from "./env";

/**
 * SEO técnico: sitemap, robots, canonical y 404 personalizada.
 *
 * El sitemap y robots se leen del servidor real; las URLs deben ser absolutas
 * (con el origen del sitio) y el panel jamás debe aparecer en el sitemap.
 */

test.describe("SEO técnico", () => {
  test("/sitemap.xml responde XML con URLs absolutas y sin /admin", async ({
    request,
  }) => {
    const response = await request.get("/sitemap.xml");
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toMatch(/xml/);

    const xml = await response.text();
    expect(xml).toMatch(/<urlset\b/);
    expect(xml).toMatch(/xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9"/);

    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(
      (match) => match[1] ?? "",
    );
    expect(locs.length).toBeGreaterThan(0);

    for (const loc of locs) {
      expect(loc, `URL no absoluta en el sitemap: ${loc}`).toMatch(/^https?:\/\//);
    }

    // Debe incluir calculadoras publicadas del seed…
    expect(locs.some((loc) => loc.includes("/calculadoras/"))).toBe(true);
    // …y nunca rutas del panel ni de la búsqueda interna.
    expect(locs.some((loc) => /\/admin(\/|$)/.test(loc))).toBe(false);
    expect(locs.some((loc) => /\/buscar/.test(loc))).toBe(false);

    // Sin duplicados.
    expect(new Set(locs).size).toBe(locs.length);
  });

  test("/robots.txt declara el sitemap y bloquea el panel", async ({
    request,
  }) => {
    const response = await request.get("/robots.txt");
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toMatch(/text\/plain/);

    const body = await response.text();
    expect(body).toMatch(/^Sitemap:\s*https?:\/\//m);
    expect(body).toMatch(/^Disallow:\s*\/admin/m);
    expect(body).toMatch(/User-Agent:/i);
  });

  test("la calculadora declara canonical absoluto", async ({ page }) => {
    const response = await page.goto("/calculadoras/tributaria/iva", {
      waitUntil: "domcontentloaded",
    });
    expect(response?.status()).toBe(200);

    const canonical = page.locator('link[rel="canonical"]');
    await expect(canonical).toHaveCount(1);
    await expect(canonical).toHaveAttribute(
      "href",
      `${e2eEnv.baseUrl}/calculadoras/tributaria/iva`,
    );

    // Y no debe pedir noindex: la ficha es indexable.
    const robotsMeta = await page
      .locator('meta[name="robots"]')
      .first()
      .getAttribute("content")
      .catch(() => null);
    if (robotsMeta) expect(robotsMeta.toLowerCase()).not.toContain("noindex");
  });

  test("una ruta inexistente devuelve 404 personalizada y navegable", async ({
    page,
  }) => {
    const response = await page.goto("/esta-ruta-no-existe-e2e-404", {
      waitUntil: "domcontentloaded",
    });
    expect(response?.status()).toBe(404);

    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "No encontramos esta página",
      }),
    ).toBeVisible();

    const main = page.locator("#contenido-principal");
    await expect(
      main.getByRole("link", { name: /Ver calculadoras/i }),
    ).toHaveAttribute("href", "/calculadoras");
    await expect(
      main.getByRole("link", { name: "Volver al inicio" }),
    ).toHaveAttribute("href", "/");

    // La 404 no debe indexarse.
    const robots = await page
      .locator('meta[name="robots"]')
      .first()
      .getAttribute("content")
      .catch(() => null);
    expect((robots ?? "").toLowerCase()).toContain("noindex");
  });
});
