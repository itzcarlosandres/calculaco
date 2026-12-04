import { spawnSync } from "node:child_process";
import path from "node:path";

import { PrismaClient } from "@prisma/client";
import dotenv from "dotenv";

/**
 * `globalSetup` de Playwright.
 *
 * Responsabilidades (requisito de la tarea de QA):
 *  a) aplicar `prisma migrate deploy` y el seed sobre `calculaco_test`,
 *  b) limpiar los eventos/artefactos de ejecuciones anteriores,
 *  c) fallar con un mensaje claro si la base de datos no está disponible.
 *
 * Nota de orden: Playwright arranca el `webServer` **antes** de ejecutar este
 * `globalSetup` (es un plugin cuyo `setup` corre primero). Por eso la
 * preparación previa al `next build` vive en `tests/e2e/server.mjs`, que llama
 * al mismo script idempotente `scripts/setup-test-db.mjs`. Aquí se vuelve a
 * garantizar el estado final por si se usa otro `webServer` o se reutiliza uno
 * (`PW_REUSE_SERVER=1`), y se comprueba la disponibilidad con un mensaje
 * accionable.
 */

const projectRoot = process.cwd();

function readTestDatabaseUrl(): string {
  dotenv.config({ path: path.join(projectRoot, ".env"), quiet: true });
  const url = process.env.TEST_DATABASE_URL?.trim();
  if (!url) {
    throw new Error(
      "Falta TEST_DATABASE_URL en .env. La suite e2e requiere una base PostgreSQL " +
        "exclusiva de pruebas (por ejemplo: " +
        "postgresql://postgres:postgres@127.0.0.1:5432/calculaco_test?schema=public).",
    );
  }
  return url;
}

async function assertDatabaseAvailable(url: string): Promise<void> {
  const prisma = new PrismaClient({ datasourceUrl: url });
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(
      "✖ La base de datos de pruebas no está disponible.\n" +
        `  DATABASE_URL usado por los tests: ${url.replace(/:[^:@/]+@/, ":***@")}\n` +
        `  Detalle: ${detail}\n` +
        "  Pasos para resolverlo:\n" +
        "   1. Inicia PostgreSQL 16 (Windows: `Start-Service postgresql-x64-16`).\n" +
        "   2. Verifica que la base `calculaco_test` exista " +
        "(creación: `createdb -U postgres calculaco_test`).\n" +
        "   3. Comprueba TEST_DATABASE_URL en .env.\n" +
        "   4. Reintenta: `pnpm exec playwright test`.\n" +
        "  La suite se aborta a propósito para no reportar resultados falsos.",
    );
  } finally {
    await prisma.$disconnect();
  }
}

function prepareDatabase(): void {
  const script = path.join(projectRoot, "scripts/setup-test-db.mjs");
  const result = spawnSync(process.execPath, [script], {
    cwd: projectRoot,
    stdio: "inherit",
    env: {
      ...process.env,
      // El seed crea el usuario EDITOR de pruebas solo fuera de producción.
      NODE_ENV: "test",
      SEED_TEST_ADMIN: process.env.SEED_TEST_ADMIN ?? "true",
    },
  });

  if (result.error) {
    throw new Error(
      `No se pudo ejecutar ${script}: ${result.error.message}`,
    );
  }
  if (result.status !== 0) {
    throw new Error(
      "La preparación de la base de pruebas falló " +
        `(scripts/setup-test-db.mjs, código ${result.status}). ` +
        "Revisa la salida anterior: no se ejecutó ningún test.",
    );
  }
}

export default async function globalSetup(): Promise<void> {
  const testDatabaseUrl = readTestDatabaseUrl();

  // (c) Falla temprano y con instrucciones si PostgreSQL no responde.
  await assertDatabaseAvailable(testDatabaseUrl);

  // (a) y (b): migraciones + seed + limpieza de artefactos e2e.
  prepareDatabase();

  console.log("[e2e] base de pruebas preparada y limpia");
}
