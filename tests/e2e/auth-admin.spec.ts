import { expect, test } from "@playwright/test";

import { e2eEnv } from "./env";
import { expectSingleH1, loginWithCredentials, logoutFromAdmin } from "./helpers";

/**
 * Autenticación y control de acceso real.
 *
 * Las credenciales se leen de `.env` (nunca se escriben en el código): el seed
 * de `calculaco_test` crea el SUPERADMIN (`ADMIN_EMAIL`/`ADMIN_PASSWORD`) y un
 * EDITOR (`TEST_ADMIN_EMAIL`/`TEST_ADMIN_PASSWORD`) sin 2FA activo.
 */

test.describe("Acceso a /admin", () => {
  test("sin sesión redirige a /login conservando el destino", async ({
    page,
  }) => {
    const response = await page.goto("/admin", {
      waitUntil: "domcontentloaded",
    });

    // proxy.ts responde 307 hacia /login?next=/admin y el login se renderiza.
    expect(response?.status()).toBe(200);
    const url = new URL(page.url());
    expect(url.pathname).toBe("/login");
    expect(url.searchParams.get("next")).toBe("/admin");

    await expectSingleH1(page, /iniciar sesión/i);
    await expect(page.getByLabel("Correo electrónico")).toBeVisible();
    await expect(page.getByLabel("Contraseña", { exact: true })).toBeVisible();
  });

  test("el superadministrador inicia sesión, ve el dashboard y cierra sesión", async ({
    page,
  }) => {
    await loginWithCredentials(
      page,
      e2eEnv.adminEmail,
      e2eEnv.adminPassword,
    );

    expect(new URL(page.url()).pathname).toBe("/admin");
    await expectSingleH1(page, /^Dashboard$/i);

    // Datos reales del panel: nombre del usuario del seed y su rol.
    await expect(
      page.getByText("Superadministrador", { exact: false }).first(),
    ).toBeVisible();
    await expect(
      page.getByRole("navigation", { name: "Secciones del panel" }),
    ).toBeVisible();

    // El dashboard muestra estado real de la base, no cifras inventadas.
    await expect(page.getByText("Base de datos", { exact: true })).toBeVisible();

    await logoutFromAdmin(page);

    expect(new URL(page.url()).pathname).toBe("/login");

    // La sesión quedó revocada: /admin vuelve a pedir credenciales.
    await page.goto("/admin", { waitUntil: "domcontentloaded" });
    await page.waitForURL(/\/login/, { timeout: 15_000 });
    await expect(page.getByRole("button", { name: "Iniciar sesión" })).toBeVisible();
  });

  test("el usuario EDITOR entra al panel pero /admin/usuarios le es denegado (RBAC real)", async ({
    page,
  }) => {
    await loginWithCredentials(
      page,
      e2eEnv.editorEmail,
      e2eEnv.editorPassword,
    );

    // El EDITOR sí tiene `dashboard.view`: ve el dashboard.
    expect(new URL(page.url()).pathname).toBe("/admin");
    await expectSingleH1(page, /^Dashboard$/i);

    // Pero no tiene `user.view`: la página debe negar el acceso, no ocultar un botón.
    const response = await page.goto("/admin/usuarios", {
      waitUntil: "domcontentloaded",
    });
    expect(response?.status()).toBe(200);

    // Se acepta redirección a la página de 403 amable o un 403 explícito.
    // El `redirect()` del servidor se resuelve de forma diferida cuando el shell
    // del layout ya se transmitió, así que hay que esperar el cambio de URL.
    await page
      .waitForURL(/\/admin\/sin-permiso/, { timeout: 10_000 })
      .catch(() => undefined);
    const deniedByRedirect = /\/admin\/sin-permiso/.test(page.url());
    const deniedInPage = await page
      .getByText(/No tienes permiso para entrar aquí/i)
      .isVisible()
      .catch(() => false);

    expect(
      deniedByRedirect || deniedInPage,
      `Se esperaba denegación de /admin/usuarios para el rol EDITOR. ` +
        `URL final: ${page.url()}`,
    ).toBe(true);

    // El control es del servidor: la lista de usuarios no se filtró al HTML.
    await expect(page.locator("main")).not.toContainText(
      e2eEnv.adminEmail,
    );

    // Y el superadministrador sí puede: se comprueba en el spec siguiente.
  });

  test("el superadministrador puede abrir /admin/usuarios (control positivo del RBAC)", async ({
    page,
  }) => {
    await loginWithCredentials(
      page,
      e2eEnv.adminEmail,
      e2eEnv.adminPassword,
    );

    const response = await page.goto("/admin/usuarios", {
      waitUntil: "domcontentloaded",
    });
    expect(response?.status()).toBe(200);
    expect(new URL(page.url()).pathname).toBe("/admin/usuarios");
    await expectSingleH1(page, /usuarios/i);
  });
});
