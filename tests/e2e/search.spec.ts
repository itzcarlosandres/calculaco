import { expect, test } from "@playwright/test";

import { expectSingleH1 } from "./helpers";

/**
 * Buscador interno (`/buscar?q=…`).
 *
 * Se comprueba contra la base real: «iva» debe devolver la calculadora de IVA
 * publicada por el seed, una consulta inexistente debe mostrar el estado vacío y
 * la página no debe indexarse.
 */

const NO_RESULTS_QUERY = "zze2econsultaquenoexiste";

test.describe("Búsqueda interna", () => {
  test("«iva» devuelve resultados reales con enlaces navegables", async ({
    page,
  }) => {
    const response = await page.goto("/buscar?q=iva", {
      waitUntil: "domcontentloaded",
    });
    expect(response?.status()).toBe(200);

    await expectSingleH1(page);
    await expect(
      page.getByRole("heading", { level: 1 }),
    ).toContainText(/buscar|resultados/i);

    const results = page.locator('main a[href^="/calculadoras/"]');
    expect(await results.count()).toBeGreaterThan(0);

    // El motor de IVA está publicado en el seed y debe aparecer.
    await expect(
      page.locator('main a[href="/calculadoras/tributaria/iva"]').first(),
    ).toBeVisible();
    await expect(page.locator("main")).toContainText(/IVA/i);

    // El enlace lleva a una ficha real (no un enlace muerto).
    const href = await page
      .locator('main a[href^="/calculadoras/"]')
      .first()
      .getAttribute("href");
    expect(href).toBeTruthy();
    const target = await page.goto(href as string, {
      waitUntil: "domcontentloaded",
    });
    expect(target?.status()).toBe(200);
    await expectSingleH1(page);
  });

  test("una consulta sin resultados muestra el estado vacío", async ({
    page,
  }) => {
    const response = await page.goto(`/buscar?q=${NO_RESULTS_QUERY}`, {
      waitUntil: "domcontentloaded",
    });
    expect(response?.status()).toBe(200);

    // Sin resultados reales: no debe haber enlaces a fichas de calculadora
    // (un enlace de ficha tiene dos segmentos: /calculadoras/<categoría>/<slug>).
    const hrefs = await page
      .locator('main a[href^="/calculadoras/"]')
      .evaluateAll((links) =>
        links.map((link) => link.getAttribute("href") ?? ""),
      );
    const detailLinks = hrefs.filter(
      (href) => href.split("/").filter(Boolean).length >= 3,
    );
    expect(detailLinks).toEqual([]);

    // Estado vacío honesto (texto en español, no una página en blanco).
    const main = page.locator("main");
    await expect(main).toContainText(
      /no (encontramos|hay|se encontraron) resultados|sin resultados|no encontramos nada/i,
    );
    await expectSingleH1(page);
  });

  test("la página de resultados no se indexa (noindex)", async ({ page }) => {
    const response = await page.goto("/buscar?q=iva", {
      waitUntil: "domcontentloaded",
    });
    expect(response?.status()).toBe(200);

    const headerRobots = response?.headers()["x-robots-tag"] ?? "";
    const metaRobots =
      (await page
        .locator('meta[name="robots"]')
        .first()
        .getAttribute("content")
        .catch(() => null)) ?? "";

    const robots = `${headerRobots} ${metaRobots}`.toLowerCase();
    expect(
      robots,
      "la búsqueda debe declarar noindex por cabecera X-Robots-Tag o meta robots",
    ).toContain("noindex");
  });
});
