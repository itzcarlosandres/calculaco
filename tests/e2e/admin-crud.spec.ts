import { expect, test } from "@playwright/test";

import { disconnectTestDb, getTestDb } from "./db";
import { e2eEnv } from "./env";
import { loginWithCredentials } from "./helpers";

/**
 * CRUD real del panel: se crea una categoría desde `/admin/categorias/nueva`,
 * se verifica en el sitio público, se edita desde `/admin/categorias/<id>` y se
 * comprueba que la mutación quedó registrada en `AuditLog` (misma transacción).
 *
 * No se simula nada: los datos se crean por la interfaz y se limpian al final
 * (el `globalTeardown` también elimina cualquier `e2e-*` que quede).
 */

const CATEGORY_NAME = "Categoría de prueba e2e";
const CATEGORY_SLUG = "e2e-categoria-prueba";
const CATEGORY_NAME_EDITED = "Categoría de prueba e2e editada";

test.describe("CRUD del panel administrativo (categorías)", () => {
  test.afterAll(async () => {
    const prisma = getTestDb();
    const categories = await prisma.category.findMany({
      where: { slug: { startsWith: "e2e-" } },
      select: { id: true },
    });
    const ids = categories.map((category) => category.id);
    if (ids.length > 0) {
      await prisma.auditLog.deleteMany({ where: { resourceId: { in: ids } } });
      await prisma.category.deleteMany({ where: { id: { in: ids } } });
    }
    await disconnectTestDb();
  });

  test("crea, verifica en el sitio público, edita y audita una categoría", async ({
    page,
  }) => {
    const prisma = getTestDb();

    // La ejecución anterior pudo dejar la categoría si se interrumpió.
    await prisma.category.deleteMany({ where: { slug: CATEGORY_SLUG } });

    await loginWithCredentials(page, e2eEnv.adminEmail, e2eEnv.adminPassword);

    // ---------------------------------------------------------------
    // 1. Crear desde el panel
    // ---------------------------------------------------------------
    const createResponse = await page.goto("/admin/categorias/nueva", {
      waitUntil: "domcontentloaded",
    });
    expect(createResponse?.status()).toBe(200);

    await page.locator("#name").fill(CATEGORY_NAME);
    await page.locator("#slug").fill(CATEGORY_SLUG);
    await page.locator("#description").fill(
      "Categoría temporal creada por la suite e2e para verificar el CRUD y la auditoría.",
    );
    await page.locator("#order").fill("999");

    await page.getByRole("button", { name: "Crear categoría" }).click();
    await page.waitForURL(/\/admin\/categorias$/, { timeout: 30_000 });

    // Aparece en el listado con su slug real.
    const row = page
      .locator("tr")
      .filter({ hasText: CATEGORY_SLUG })
      .first();
    await expect(row).toBeVisible();
    await expect(row).toContainText(CATEGORY_NAME);

    const created = await prisma.category.findUnique({
      where: { slug: CATEGORY_SLUG },
      select: { id: true, isActive: true, kind: true },
    });
    expect(created, "la categoría debe existir en la base").toBeTruthy();
    expect(created?.kind).toBe("CALCULATOR");
    expect(created?.isActive).toBe(true);

    // ---------------------------------------------------------------
    // 2. Verificarla en el sitio público
    // ---------------------------------------------------------------
    const publicResponse = await page.goto(
      `/calculadoras/${CATEGORY_SLUG}`,
      { waitUntil: "domcontentloaded" },
    );
    expect(publicResponse?.status()).toBe(200);
    await expect(
      page.getByRole("heading", { level: 1, name: /calculadoras de .*e2e/i }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Calculadoras", exact: true }).first(),
    ).toBeVisible();

    // ---------------------------------------------------------------
    // 3. Editar (nombre) y ver el cambio reflejado
    // ---------------------------------------------------------------
    await page.goto("/admin/categorias", { waitUntil: "domcontentloaded" });
    const editRow = page.locator("tr").filter({ hasText: CATEGORY_SLUG }).first();
    await editRow.getByRole("link", { name: "Editar" }).click();
    await page.waitForURL(/\/admin\/categorias\/[^/]+$/, { timeout: 20_000 });

    await expect(page.locator("#name")).toHaveValue(CATEGORY_NAME);
    await page.locator("#name").fill(CATEGORY_NAME_EDITED);
    await page.getByRole("button", { name: "Guardar cambios" }).click();
    await page.waitForURL(/\/admin\/categorias$/, { timeout: 30_000 });

    const editedRow = page
      .locator("tr")
      .filter({ hasText: CATEGORY_SLUG })
      .first();
    await expect(editedRow).toContainText(CATEGORY_NAME_EDITED);

    // El sitio público revalida la ruta al editar; el ISR puede tardar un
    // instante en servir la versión nueva. Se reintenta con recarga.
    await expect(async () => {
      const publicAfterEdit = await page.goto(`/calculadoras/${CATEGORY_SLUG}`, {
        waitUntil: "domcontentloaded",
      });
      expect(publicAfterEdit?.status()).toBe(200);
      await expect(
        page.getByRole("heading", {
          level: 1,
          name: /categor[ií]a de prueba e2e editada/i,
        }),
      ).toBeVisible({ timeout: 3000 });
    }).toPass({ timeout: 30_000 });

    // ---------------------------------------------------------------
    // 4. Auditoría: una fila por mutación, con actor y before/after
    // ---------------------------------------------------------------
    const auditLogs = await prisma.auditLog.findMany({
      where: {
        resourceType: "Category",
        resourceId: created?.id ?? "",
      },
      orderBy: { createdAt: "asc" },
      select: {
        action: true,
        actorEmail: true,
        before: true,
        after: true,
      },
    });

    expect(
      auditLogs.map((log) => log.action),
      "crear y editar deben quedar auditados",
    ).toEqual(["admin.category.create", "admin.category.update"]);

    expect(auditLogs[0]?.actorEmail).toBe(e2eEnv.adminEmail);
    expect(auditLogs[0]?.after).toMatchObject({
      name: CATEGORY_NAME,
      slug: CATEGORY_SLUG,
    });
    expect(auditLogs[1]?.before).toMatchObject({ name: CATEGORY_NAME });
    expect(auditLogs[1]?.after).toMatchObject({ name: CATEGORY_NAME_EDITED });
  });
});
