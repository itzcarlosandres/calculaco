import { test, expect } from "@playwright/test";

/**
 * Valores legales por año, enlaces compartidos y PWA.
 *
 * Cubre el contenido que más se busca («salario mínimo 2026», «UVT 2026») y dos
 * capacidades nuevas: compartir un cálculo por URL y la instalación como app con
 * respaldo offline.
 */

test.describe("Valores legales por año", () => {
  test("el índice lista los valores con su estado de verificación", async ({ page }) => {
    const response = await page.goto("/valores-legales", { waitUntil: "domcontentloaded" });
    expect(response?.status()).toBe(200);

    await expect(
      page.getByRole("heading", { level: 1, name: /Valores legales y económicos de Colombia/i }),
    ).toBeVisible();

    for (const name of ["Salario mínimo", "UVT", "Auxilio de transporte", "Jornada laboral"]) {
      await expect(page.getByRole("heading", { level: 2, name })).toBeVisible();
    }

    // Nunca se muestra una cifra sin verificar.
    await expect(page.getByText(/Pendiente de verificación|Verificado/).first()).toBeVisible();
  });

  test("la página de un año muestra el valor, la norma y la fuente", async ({ page }) => {
    const response = await page.goto("/valores-legales/uvt/2026", {
      waitUntil: "domcontentloaded",
    });
    expect(response?.status()).toBe(200);

    await expect(page.getByRole("heading", { level: 1 })).toContainText("2026");
    await expect(page.getByText("52.374").first()).toBeVisible();
    await expect(page.getByText(/Resolución DIAN/i).first()).toBeVisible();

    // Enlace a la fuente oficial (con rel de seguridad).
    const source = page.locator('a[href^="http"]').filter({ hasText: /DIAN/i }).first();
    await expect(source).toBeVisible();
    await expect(source).toHaveAttribute("rel", /noopener/);

    // Vuelta al histórico del parámetro.
    await expect(
      page.getByRole("link", { name: /Ver el histórico/i }),
    ).toBeVisible();
  });

  test("un año no verificado lo declara en lugar de inventar una cifra", async ({ page }) => {
    const response = await page.goto("/valores-legales/uvt/2024", {
      waitUntil: "domcontentloaded",
    });
    expect(response?.status()).toBe(200);

    await expect(page.getByText(/Pendiente de verificación/i).first()).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).not.toContainText("$");
  });

  test("el sitemap incluye las páginas de valores legales", async ({ request }) => {
    const response = await request.get("/sitemap.xml");
    expect(response.status()).toBe(200);
    const xml = await response.text();

    expect(xml).toContain("/valores-legales");
    expect(xml).toContain("/valores-legales/uvt/2026");
    expect(xml).not.toContain("/admin");
  });
});

test.describe("Compartir un cálculo por URL", () => {
  test("el enlace con parámetros calcula el resultado en el servidor", async ({ page }) => {
    const response = await page.goto("/calculadoras/tributaria/iva?monto=200000", {
      waitUntil: "domcontentloaded",
    });
    expect(response?.status()).toBe(200);

    const resultSection = page.locator('section[aria-labelledby="resultado-titulo"]');
    await expect(resultSection).toBeVisible();
    // 200.000 + IVA 19 % = 238.000, visible desde el primer render.
    await expect(resultSection.getByText(/\$\s?238\.000/).first()).toBeVisible();

    // El campo del formulario llega precargado con el valor compartido.
    await expect(page.locator("input#field-monto")).toHaveValue("200000");

    // El canonical se mantiene limpio para no duplicar contenido en Google.
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      /\/calculadoras\/tributaria\/iva$/,
    );
  });

  test("el botón «Copiar enlace» produce una URL con los datos del cálculo", async ({
    page,
  }) => {
    await page.goto("/calculadoras/tributaria/iva", { waitUntil: "domcontentloaded" });
    await page.locator("input#field-monto").fill("300000");
    await page.waitForTimeout(1200);

    const copyButton = page.getByRole("button", { name: /Copiar enlace/i });
    await expect(copyButton).toBeVisible();
    await copyButton.click();

    const clipboard = await page.evaluate(() => navigator.clipboard.readText());
    expect(clipboard).toContain("/calculadoras/tributaria/iva");
    expect(clipboard).toContain("monto=300000");
  });
});

test.describe("PWA", () => {
  test("el manifest es válido e instalable", async ({ request }) => {
    const response = await request.get("/manifest.webmanifest");
    expect(response.status()).toBe(200);

    const manifest = (await response.json()) as {
      name: string;
      start_url: string;
      display: string;
      icons: Array<{ sizes: string; src: string }>;
      shortcuts: unknown[];
    };

    expect(manifest.name).toContain("CalculaCO");
    expect(manifest.start_url).toBe("/");
    expect(manifest.display).toBe("standalone");
    expect(manifest.icons.some((icon) => icon.sizes === "192x192")).toBe(true);
    expect(manifest.icons.some((icon) => icon.sizes === "512x512")).toBe(true);
    expect(manifest.shortcuts.length).toBeGreaterThan(0);
  });

  test("el service worker y la página offline están disponibles", async ({ request }) => {
    const worker = await request.get("/sw.js");
    expect(worker.status()).toBe(200);
    expect(await worker.text()).toContain("calculaco-");

    const offline = await request.get("/offline");
    expect(offline.status()).toBe(200);
    expect(await offline.text()).toContain("Sin conexión");
  });
});

test.describe("Indicadores económicos y aportes a salud y pensión", () => {
  test("la home muestra los indicadores con fuente y sin cifras inventadas", async ({
    page,
  }) => {
    const response = await page.goto("/", { waitUntil: "domcontentloaded" });
    expect(response?.status()).toBe(200);

    const section = page.locator('section[aria-labelledby="indicadores"]');
    await expect(section).toBeVisible();

    // TRM, inflación anual, inflación mensual y UVT.
    await expect(section.getByText(/Tasa representativa del mercado/i)).toBeVisible();
    await expect(section.getByText(/Inflación anual/i)).toBeVisible();
    await expect(section.getByText(/Inflación mensual/i)).toBeVisible();

    // Cada tarjeta declara su fuente; los valores o el estado pendiente son reales.
    await expect(section.getByText(/Fuente:/i).first()).toBeVisible();
    expect(await section.getByText(/NaN|undefined|null/).count()).toBe(0);
  });

  test("la calculadora de salud y pensión calcula empleado e independiente", async ({
    page,
  }) => {
    const response = await page.goto("/calculadoras/laboral/salud-y-pension", {
      waitUntil: "domcontentloaded",
    });
    expect(response?.status()).toBe(200);

    const result = page.locator('section[aria-labelledby="resultado-titulo"]');
    await expect(result.getByText(/Descuento del empleado/i)).toBeVisible();
    // Salario de ejemplo 3.000.000 con 4 % + 4 % = 240.000.
    await expect(result.getByText(/\$\s?240\.000/).first()).toBeVisible();
    // El desglose vive en su propia sección, fuera de la tarjeta de resultado.
    await expect(page.getByText(/Base de cotización \(IBC\)/i).first()).toBeVisible();

    // Cambia a independiente: la etiqueta del resultado se actualiza.
    await page.locator("select#field-perfil").selectOption("independiente");
    await expect(
      result.getByText(/Aporte mensual a salud y pensión/i),
    ).toBeVisible({ timeout: 20_000 });
  });
});