import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/**
 * Utilidades compartidas por los specs e2e.
 *
 * Nada aquí simula comportamiento: el login usa el formulario real (Server
 * Action de Auth.js), la accesibilidad usa `@axe-core/playwright` sobre la
 * página renderizada y las aserciones de JSON-LD parten del HTML servido.
 */

const LOGIN_TIMEOUT_MS = 30_000;

/**
 * Inicia sesión con el formulario real de `/login`.
 *
 * Devuelve la URL final (normalmente `/admin`). Si la cuenta tuviera 2FA, el
 * flujo llevaría a `/login/2fa`; el usuario del seed no lo tiene activo, así que
 * se falla con un mensaje explícito en lugar de esperar en silencio.
 */
export async function loginWithCredentials(
  page: Page,
  email: string,
  password: string,
): Promise<string> {
  await page.goto("/login", { waitUntil: "domcontentloaded" });

  await page.getByLabel("Correo electrónico").fill(email);
  await page.getByLabel("Contraseña", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Iniciar sesión" }).click();

  await page.waitForURL(
    (url) =>
      url.pathname.startsWith("/admin") || url.pathname === "/login/2fa",
    { timeout: LOGIN_TIMEOUT_MS },
  );

  if (new URL(page.url()).pathname === "/login/2fa") {
    throw new Error(
      "El usuario de pruebas tiene 2FA activo: el seed debería crear la cuenta " +
        "sin segundo factor. Revisa prisma/seed.ts y la base calculaco_test.",
    );
  }

  return page.url();
}

/** Cierra la sesión desde el shell del panel (form con Server Action real). */
export async function logoutFromAdmin(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Cerrar sesión" }).first().click();
  await page.waitForURL(/\/login/, { timeout: LOGIN_TIMEOUT_MS });
}

export type AxeAnalysis = Awaited<ReturnType<AxeBuilder["analyze"]>>;

/**
 * Ejecuta axe con las etiquetas WCAG 2.0/2.1/2.2 A y AA.
 * Devuelve las violaciones graves (`serious`/`critical`) ya formateadas.
 */
export async function findSeriousA11yViolations(
  page: Page,
  context: string,
): Promise<{ blocking: AxeAnalysis["violations"]; all: AxeAnalysis["violations"] }> {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();

  const blocking = results.violations.filter(
    (violation) =>
      violation.impact === "serious" || violation.impact === "critical",
  );

  if (blocking.length > 0) {
    await test.info().attach(`axe-${context}.json`, {
      body: JSON.stringify(
        blocking.map((violation) => ({
          id: violation.id,
          impact: violation.impact,
          help: violation.help,
          helpUrl: violation.helpUrl,
          nodes: violation.nodes.map((node) => ({
            target: node.target,
            html: node.html.slice(0, 300),
            failureSummary: node.failureSummary,
          })),
        })),
        null,
        2,
      ),
      contentType: "application/json",
    });
  }

  return { blocking, all: results.violations };
}

/** Falla si axe encuentra violaciones `serious` o `critical`. */
export async function expectNoSeriousA11yViolations(
  page: Page,
  context: string,
): Promise<void> {
  const { blocking } = await findSeriousA11yViolations(page, context);
  const summary = blocking
    .map(
      (violation) =>
        `• [${violation.impact}] ${violation.id}: ${violation.help} ` +
        `(${violation.nodes.length} nodo(s)) → ${violation.helpUrl}`,
    )
    .join("\n");

  expect(
    blocking,
    `Violaciones de accesibilidad serious/critical en «${context}»:\n${summary}`,
  ).toHaveLength(0);
}

/** Texto visible del `<h1>` (y comprobación de que existe exactamente uno). */
export async function expectSingleH1(page: Page, matcher?: RegExp): Promise<string> {
  const headings = page.locator("h1");
  await expect(headings).toHaveCount(1);
  const text = (await headings.textContent())?.trim() ?? "";
  expect(text.length).toBeGreaterThan(0);
  if (matcher) expect(text).toMatch(matcher);
  return text;
}

/**
 * Marca la ventana actual. Sirve para demostrar que una interacción **no**
 * recargó ni navegó: una recarga borra la marca.
 */
export async function markPageInstance(page: Page): Promise<void> {
  await page.evaluate(() => {
    (window as unknown as Record<string, unknown>).__e2ePageInstance =
      crypto.randomUUID();
  });
}

/** Devuelve el marcador si la página no se recargó; `null` si se perdió. */
export async function readPageInstance(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    const value = (window as unknown as Record<string, unknown>)
      .__e2ePageInstance;
    return typeof value === "string" ? value : null;
  });
}

/** `true` si el elemento es visible sin esperar; útil para estados alternos. */
export async function isVisible(locator: {
  isVisible: () => Promise<boolean>;
}): Promise<boolean> {
  return locator.isVisible().catch(() => false);
}
