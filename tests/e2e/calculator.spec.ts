import { expect, test, type Page } from "@playwright/test";

import {
  expectSingleH1,
  markPageInstance,
  readPageInstance,
} from "./helpers";
import {
  jsonLdNodeTypes,
  parseJsonLdGraph,
  validateBreadcrumbPositions,
} from "./jsonld-parser";

/**
 * Ficha de calculadora: render, datos estructurados, cálculo real, portapapeles,
 * impresión, migas, FAQ, fuentes y el bloqueo honesto de parámetros pendientes.
 *
 * Se usa la calculadora de IVA porque su único parámetro (`iva-general`) está
 * verificado en el seed: 100.000 + 19 % = 119.000.
 */

const RESULT_SECTION = 'section[aria-labelledby="resultado-titulo"]';

async function readGraphJsonLd(page: Page) {
  const blocks = await page
    .locator('script[type="application/ld+json"]')
    .allTextContents();
  expect(blocks.length, "la ficha debe publicar JSON-LD").toBeGreaterThan(0);

  const graphBlock = blocks.find((block) => block.includes('"@graph"'));
  expect(
    graphBlock,
    "la ficha debe publicar un JSON-LD con @graph",
  ).toBeTruthy();

  return parseJsonLdGraph(graphBlock as string);
}

test.describe("Calculadora de IVA (/calculadoras/tributaria/iva)", () => {
  test("renderiza H1, formulario, JSON-LD válido, breadcrumbs, FAQ y fuentes", async ({
    page,
  }) => {
    const response = await page.goto("/calculadoras/tributaria/iva", {
      waitUntil: "domcontentloaded",
    });
    expect(response?.status()).toBe(200);

    await expectSingleH1(page, /calculadora de iva/i);

    // Formulario accesible construido a partir del contrato del motor.
    const form = page.getByRole("form", {
      name: "Formulario de Calculadora de IVA",
    });
    await expect(form).toBeVisible();
    // El wrapper del campo repite el `id` del control (defecto conocido de
    // `CalculatorRunner`); se apunta al control real por etiqueta.
    await expect(form.locator("input#field-monto")).toBeVisible();
    await expect(form.locator("select#field-modo")).toBeVisible();
    await expect(form.locator("select#field-tarifa")).toBeVisible();
    await expect(
      form.getByRole("button", { name: "Calcular" }),
    ).toBeVisible();
    await expect(
      form.getByRole("button", { name: "Reiniciar" }),
    ).toBeVisible();

    // JSON-LD: @graph con BreadcrumbList, FAQPage y WebPage.
    const graph = await readGraphJsonLd(page);
    const types = jsonLdNodeTypes(graph);
    expect(types).toEqual(
      expect.arrayContaining(["BreadcrumbList", "FAQPage", "WebPage"]),
    );
    validateBreadcrumbPositions(graph);

    const webPage = graph.nodes.find((node) => node["@type"] === "WebPage");
    expect(webPage?.url).toMatch(/\/calculadoras\/tributaria\/iva$/);
    expect(typeof webPage?.dateModified).toBe("string");

    const faqPage = graph.nodes.find((node) => node["@type"] === "FAQPage");
    expect(Array.isArray(faqPage?.mainEntity)).toBe(true);
    expect((faqPage?.mainEntity as unknown[]).length).toBeGreaterThan(0);

    // Migas de pan visibles y coherentes con el JSON-LD.
    const breadcrumb = page.getByRole("navigation", {
      name: "Ruta de navegación",
    });
    await expect(breadcrumb).toBeVisible();
    await expect(
      breadcrumb.getByRole("link", { name: "Inicio", exact: true }),
    ).toBeVisible();
    await expect(
      breadcrumb.getByRole("link", { name: "Tributaria" }),
    ).toBeVisible();

    // FAQ y fuentes editoriales.
    await expect(
      page.getByRole("heading", { name: "Preguntas frecuentes" }),
    ).toBeVisible();
    const faq = page
      .locator("details")
      .filter({ hasText: "¿Qué tarifa de IVA aplica en Colombia?" })
      .first();
    await expect(faq).toBeVisible();
    await faq.locator("summary").click();
    await expect(faq.getByText(/La tarifa general es del 19 %/)).toBeVisible();

    await expect(
      page.getByRole("heading", { name: "Fuentes y referencias" }),
    ).toBeVisible();
    await expect(
      page.getByText("Estatuto Tributario colombiano", { exact: true }),
    ).toBeVisible();
  });

  test("calcula 100.000 + IVA 19 % = 119.000 y recalcula al cambiar el monto sin recargar", async ({
    page,
  }) => {
    await page.goto("/calculadoras/tributaria/iva", {
      waitUntil: "domcontentloaded",
    });

    const resultSection = page.locator(RESULT_SECTION);
    await expect(resultSection).toBeVisible({ timeout: 20_000 });

    // Valor por defecto del motor: 100.000 con tarifa general.
    await expect(
      resultSection.getByText(/\$\s?119\.000/).first(),
    ).toBeVisible();
    await expect(
      resultSection.getByText("Total con IVA", { exact: true }).first(),
    ).toBeVisible();

    // Marca de instancia: si hubiera recarga/navegación, desaparecería.
    await markPageInstance(page);
    const urlBefore = page.url();

    const monto = page.locator("input#field-monto");
    await monto.fill("200000");

    // Recálculo real vía Server Action (debounce 450 ms), sin recargar.
    await expect(
      resultSection.getByText(/\$\s?238\.000/).first(),
    ).toBeVisible({ timeout: 20_000 });

    expect(await readPageInstance(page)).not.toBeNull();
    expect(page.url()).toBe(urlBefore);
    // El campo conserva lo escrito: no hubo navegación que reinicie el formulario.
    await expect(monto).toHaveValue("200000");
  });

  test("«Copiar resultado» escribe en el portapapeles y «Imprimir» llama a window.print", async ({
    page,
  }) => {
    await page.goto("/calculadoras/tributaria/iva", {
      waitUntil: "domcontentloaded",
    });
    const resultSection = page.locator(RESULT_SECTION);
    await expect(resultSection).toBeVisible({ timeout: 20_000 });
    await expect(
      resultSection.getByText(/\$\s?119\.000/).first(),
    ).toBeVisible();

    // La impresión no se puede automatizar (abre el diálogo del sistema): se
    // verifica que el botón real invoca `window.print` (no es decorativo).
    await page.evaluate(() => {
      const target = window as unknown as { __e2ePrintCalls: number };
      target.__e2ePrintCalls = 0;
      window.print = () => {
        target.__e2ePrintCalls += 1;
      };
    });

    await resultSection.getByRole("button", { name: "Imprimir" }).click();
    await expect
      .poll(async () =>
        page.evaluate(
          () =>
            (window as unknown as { __e2ePrintCalls?: number })
              .__e2ePrintCalls ?? 0,
        ),
      )
      .toBe(1);

    // Permiso de portapapeles concedido en la config; se lee el contenido real.
    await resultSection
      .getByRole("button", { name: "Copiar resultado" })
      .click();
    await expect(
      resultSection.getByRole("button", { name: "Copiado" }),
    ).toBeVisible();

    const clipboard = await page.evaluate(() => navigator.clipboard.readText());
    expect(clipboard).toContain("Calculadora de IVA");
    expect(clipboard).toContain("Total con IVA");
    expect(clipboard).toMatch(/119\.000/);
  });
});

test.describe("Calculadora laboral (/calculadoras/laboral/cesantias)", () => {
  test("calcula cesantías de un año completo o muestra el bloqueo honesto si falta un parámetro", async ({
    page,
  }) => {
    const response = await page.goto("/calculadoras/laboral/cesantias", {
      waitUntil: "domcontentloaded",
    });
    expect(response?.status()).toBe(200);
    await expectSingleH1(page);

    const form = page.getByRole("form", {
      name: /Formulario de .*cesant/i,
    });
    await expect(form).toBeVisible();

    // Requiere fechas (sin valores por defecto): el estado inicial honesto es
    // «Completa los datos», no una cifra inventada.
    await expect(
      page.getByRole("heading", { name: "Completa los datos para calcular" }),
    ).toBeVisible();

    // Caso de ejemplo documentado: año completo, sin auxilio de transporte.
    await form.locator("input#field-salarioMensual").fill("2000000");
    await form.locator("input#field-fechaIngreso").fill("2026-01-01");
    await form.locator("input#field-fechaRetiro").fill("2026-12-31");
    await form
      .locator("select#field-recibeAuxilioTransporte")
      .selectOption("no");
    await form.getByRole("button", { name: "Calcular" }).click();

    const resultSection = page.locator(RESULT_SECTION);
    const blockedPanel = page.getByRole("heading", {
      name: "Resultado no disponible",
    });

    await expect
      .poll(
        async () => {
          if (await resultSection.isVisible()) return "result";
          if (await blockedPanel.isVisible()) return "blocked";
          return "pending";
        },
        { timeout: 30_000 },
      )
      .not.toBe("pending");

    if (await blockedPanel.isVisible()) {
      // Bloqueo honesto: explica el vacío y enumera los parámetros faltantes.
      const panel = blockedPanel.locator("xpath=ancestor::div[1]");
      await expect(panel).toContainText(
        /Parámetros requeridos|no disponible/i,
      );
      await expect(
        page.getByText(/no mostrar una cifra sin respaldo/i),
      ).toBeVisible();
    } else {
      // Resultado real y verificable: 360 días comerciales = 30 días de salario.
      await expect(
        resultSection.getByText("Cesantías causadas", { exact: true }),
      ).toBeVisible();
      await expect(
        resultSection.getByText(/\$\s?2\.000\.000/).first(),
      ).toBeVisible();
      await expect(
        page.getByText("Parámetros legales utilizados y su fuente"),
      ).toBeVisible();
    }
  });
});
