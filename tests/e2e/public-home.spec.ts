import { expect, test } from "@playwright/test";

import { expectSingleH1 } from "./helpers";

/**
 * Home pública: contenido, navegación, tema y menú móvil.
 *
 * Datos reales: el catálogo y los enlaces provienen del seed de la base de
 * pruebas (`calculaco_test`), no de fixtures inventados.
 */

test.describe("Home pública", () => {
  test("responde 200 y muestra el H1, header y footer del sitio", async ({
    page,
  }) => {
    const response = await page.goto("/", { waitUntil: "domcontentloaded" });
    expect(response?.status()).toBe(200);

    await expectSingleH1(page, /calculadoras gratuitas para colombia/i);

    // Header con la marca y la navegación principal.
    const header = page.getByRole("banner");
    await expect(header).toBeVisible();
    await expect(
      // El enlace del logo no usa `aria-label`: su nombre accesible viene del
      // texto visible («CalculaCO» + eslogan), requisito de axe
      // `label-content-name-mismatch`.
      header.getByRole("link", { name: /CalculaCO/i }),
    ).toBeVisible();

    const primaryNav = page.getByRole("navigation", {
      name: "Navegación principal",
    });
    await expect(primaryNav).toBeVisible();
    await expect(primaryNav.getByRole("link", { name: "Inicio" })).toBeVisible();
    await expect(
      primaryNav.getByRole("link", { name: "Calculadoras", exact: true }),
    ).toBeVisible();

    // Footer con el aviso de responsabilidad exigido por el proyecto.
    const footer = page.getByRole("contentinfo");
    await expect(footer).toBeVisible();
    await expect(
      footer.getByRole("heading", { name: "Aviso de responsabilidad" }),
    ).toBeVisible();
    await expect(
      footer.getByRole("link", { name: /Política de privacidad/i }),
    ).toBeVisible();
  });

  test("la navegación del header lleva al catálogo real de calculadoras", async ({
    page,
  }) => {
    await page.goto("/", { waitUntil: "domcontentloaded" });

    await page
      .getByRole("navigation", { name: "Navegación principal" })
      .getByRole("link", { name: "Calculadoras", exact: true })
      .click();

    await page.waitForURL(/\/calculadoras$/, { timeout: 15_000 });
    await expectSingleH1(page, /calculadoras gratuitas para colombia/i);

    // El catálogo se alimenta del seed: al menos una calculadora publicada.
    const calculatorLinks = page.locator(
      'main a[href^="/calculadoras/"]',
    );
    expect(await calculatorLinks.count()).toBeGreaterThan(0);
  });

  test("el selector de tema cambia la clase `dark` del documento", async ({
    page,
  }) => {
    await page.goto("/", { waitUntil: "domcontentloaded" });
    const html = page.locator("html");
    await expect(html).not.toHaveClass(/dark/);

    // Oscuro
    await page
      .getByRole("button", { name: "Cambiar tema de color" })
      .first()
      .click();
    await page.getByRole("menuitemradio", { name: "Oscuro" }).click();
    await expect(html).toHaveClass(/dark/);
    // El tema se persiste en localStorage (next-themes); debe sobrevivir a una
    // navegación completa.
    await page.goto("/calculadoras", { waitUntil: "domcontentloaded" });
    await expect(page.locator("html")).toHaveClass(/dark/);

    // Claro
    await page
      .getByRole("button", { name: "Cambiar tema de color" })
      .first()
      .click();
    await page.getByRole("menuitemradio", { name: "Claro" }).click();
    await expect(page.locator("html")).not.toHaveClass(/dark/);
  });

  test("menú móvil (390×844): abre, muestra navegación y cierra", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    // `networkidle` asegura que la hidratación terminó: el botón del menú
    // necesita JavaScript para abrir el Sheet.
    await page.goto("/", { waitUntil: "networkidle" });

    // En móvil la navegación de escritorio está oculta; el menú es un Sheet.
    await expect(
      page.getByRole("button", { name: "Abrir menú de navegación" }),
    ).toBeVisible();
    await expect(
      page.getByRole("navigation", { name: "Navegación principal" }),
    ).toBeHidden();

    const dialog = page.getByRole("dialog");
    // Reintenta la apertura hasta que el diálogo esté visible: evita carreras
    // entre la hidratación y el clic en máquinas lentas.
    await expect(async () => {
      await page
        .getByRole("button", { name: "Abrir menú de navegación" })
        .click();
      await expect(dialog).toBeVisible({ timeout: 2000 });
    }).toPass({ timeout: 20_000 });
    await expect(dialog.getByRole("heading", { name: "Menú" })).toBeVisible();

    const mobileNav = dialog.getByRole("navigation", {
      name: "Navegación móvil",
    });
    await expect(mobileNav).toBeVisible();
    await expect(
      mobileNav.getByRole("link", { name: /Calculadoras/ }),
    ).toBeVisible();
    // El buscador también está disponible en el menú móvil. Ahora es un
    // `combobox` con autocompletado (patrón ARIA), no un searchbox simple.
    await expect(
      dialog.getByRole("combobox", { name: /Buscar/i }),
    ).toBeVisible();

    // Cerrar con Escape devuelve el foco a la página sin navegar.
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    expect(new URL(page.url()).pathname).toBe("/");
  });

  test("los enlaces a calculadoras reales del footer llevan a fichas publicadas", async ({
    page,
  }) => {
    await page.goto("/", { waitUntil: "domcontentloaded" });

    const footer = page.getByRole("contentinfo");
    const liquidacion = footer.getByRole("link", {
      name: "Liquidación laboral",
    });
    await expect(liquidacion).toHaveAttribute(
      "href",
      "/calculadoras/laboral/liquidacion-laboral",
    );

    const response = await page.goto(
      "/calculadoras/laboral/liquidacion-laboral",
      { waitUntil: "domcontentloaded" },
    );
    expect(response?.status()).toBe(200);
    await expectSingleH1(page);

    // No es una página vacía: hay formulario y secciones editoriales reales.
    await expect(
      page.getByRole("form", { name: /Formulario de/i }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Preguntas frecuentes" }),
    ).toBeVisible();
  });
});
