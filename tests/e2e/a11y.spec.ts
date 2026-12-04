import { expect, test } from "@playwright/test";

import { e2eEnv } from "./env";
import {
  expectNoSeriousA11yViolations,
  loginWithCredentials,
} from "./helpers";

/**
 * Auditoría de accesibilidad con `@axe-core/playwright` sobre páginas reales
 * (WCAG 2.0/2.1/2.2 A y AA). Falla solo con violaciones `serious` o `critical`.
 *
 * Se audita: home, una ficha de calculadora, el login y un listado del panel.
 */

test.describe("Accesibilidad (axe-core)", () => {
  test("home sin violaciones serious/critical", async ({ page }) => {
    const response = await page.goto("/", { waitUntil: "domcontentloaded" });
    expect(response?.status()).toBe(200);
    await expectNoSeriousA11yViolations(page, "home");
  });

  test("ficha de calculadora sin violaciones serious/critical", async ({
    page,
  }) => {
    await page.goto("/calculadoras/tributaria/iva", {
      waitUntil: "domcontentloaded",
    });
    // Espera el resultado para auditar también el bloque de resultados.
    await page
      .locator('section[aria-labelledby="resultado-titulo"]')
      .waitFor({ state: "visible", timeout: 20_000 });

    await expectNoSeriousA11yViolations(page, "calculadora-iva");
  });

  test("login sin violaciones serious/critical", async ({ page }) => {
    const response = await page.goto("/login", {
      waitUntil: "domcontentloaded",
    });
    expect(response?.status()).toBe(200);
    await expectNoSeriousA11yViolations(page, "login");
  });

  test("listado de calculadoras del panel sin violaciones serious/critical", async ({
    page,
  }) => {
    await loginWithCredentials(page, e2eEnv.adminEmail, e2eEnv.adminPassword);

    const response = await page.goto("/admin/calculadoras", {
      waitUntil: "domcontentloaded",
    });
    expect(response?.status()).toBe(200);
    await expect(
      page.getByRole("navigation", { name: "Secciones del panel" }),
    ).toBeVisible();

    await expectNoSeriousA11yViolations(page, "admin-calculadoras");
  });
});
