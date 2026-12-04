#!/usr/bin/env node
/**
 * Prepara la base de datos de pruebas (`calculaco_test`) para la suite de
 * Playwright.
 *
 * Problema que resuelve: `webServer` de Playwright ejecuta un comando en un
 * proceso hijo, así que no basta con `$env:DATABASE_URL` en la sesión de la
 * terminal. Este script lee `TEST_DATABASE_URL` del `.env`, la exporta como
 * `DATABASE_URL` **solo para los procesos hijos** (migraciones y seed) y deja la
 * base lista antes de `next build` + `next start`.
 *
 * Pasos:
 *   1. Valida que el destino sea realmente una base de pruebas (nombre con
 *      `test`) y que PostgreSQL responda; si no, falla con un mensaje claro.
 *   2. `prisma migrate deploy` (idempotente).
 *   3. `prisma/seed.ts` (idempotente): roles, permisos, categorías,
 *      calculadoras, parámetros legales, usuarios de prueba, etc.
 *   4. Limpia artefactos que dejan las ejecuciones anteriores de Playwright
 *      (categorías/calculadoras `e2e-*`, sesiones, intentos de login) para que
 *      la suite sea repetible.
 *
 * Uso:
 *   node scripts/setup-test-db.mjs            # prepara y limpia
 *   node scripts/setup-test-db.mjs --check    # solo comprueba disponibilidad
 *   node scripts/setup-test-db.mjs --no-seed  # migra sin volver a sembrar
 *
 * Es invocado por `tests/e2e/server.mjs` (antes del build) y por
 * `tests/e2e/global-setup.ts` (Playwright exige que el globalSetup prepare la
 * base, aunque en la práctica el wrapper ya la haya preparado).
 */

import { spawnSync } from "node:child_process";
import net from "node:net";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import dotenv from "dotenv";

const projectRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

dotenv.config({ path: path.join(projectRoot, ".env"), quiet: true });

const args = new Set(process.argv.slice(2));
const onlyCheck = args.has("--check");
const skipSeed = args.has("--no-seed");

/** Marca de salida usada por los llamadores para mensajes de error claros. */
const EXIT_NO_DB = 2;

function log(message) {
  console.log(`[setup-test-db] ${message}`);
}

function fail(message, code = 1) {
  console.error(`\n[setup-test-db] ✖ ${message}\n`);
  process.exit(code);
}

function parseTestUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    fail(
      "TEST_DATABASE_URL no es una URL válida. Revisa el valor en .env " +
        '(por ejemplo: postgresql://postgres:postgres@127.0.0.1:5432/calculaco_test?schema=public).',
    );
  }

  if (!["postgres:", "postgresql:"].includes(parsed.protocol)) {
    fail(
      `TEST_DATABASE_URL debe ser una URL de PostgreSQL (protocolo recibido: ${parsed.protocol}).`,
    );
  }

  const database = decodeURIComponent(parsed.pathname.replace(/^\/+/, ""));
  if (!database) fail("TEST_DATABASE_URL no incluye el nombre de la base.");

  // Cinturón de seguridad: nunca se migra ni se limpia la base de desarrollo por
  // accidente. El nombre debe identificar explícitamente una base de pruebas.
  if (!/(^|[_-])test($|[_-])/i.test(database)) {
    fail(
      `La base destino "${database}" no parece una base de pruebas. ` +
        "Por seguridad solo se prepara una base cuyo nombre contenga «test». " +
        "Revisa TEST_DATABASE_URL en .env.",
    );
  }

  return {
    database,
    host: parsed.hostname || "127.0.0.1",
    port: Number(parsed.port || 5432),
    url: rawUrl,
  };
}

function describeTarget(target) {
  /** Enmascara la contraseña para poder imprimir el destino sin secretos. */
  const safe = new URL(target.url);
  if (safe.password) safe.password = "***";
  return safe.toString();
}

function canConnect(host, port, timeoutMs = 3000) {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host, port });
    const settle = (ok, error) => {
      socket.removeAllListeners();
      socket.destroy();
      resolve({ ok, error });
    };
    socket.setTimeout(timeoutMs);
    socket.once("connect", () => settle(true));
    socket.once("timeout", () =>
      settle(false, new Error(`tiempo de espera agotado (${timeoutMs} ms)`)),
    );
    socket.once("error", (error) => settle(false, error));
  });
}

async function waitForDatabase(target, attempts = 5, delayMs = 1000) {
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const result = await canConnect(target.host, target.port);
    if (result.ok) return;
    if (attempt === attempts) {
      fail(
        `No se pudo conectar a PostgreSQL en ${target.host}:${target.port} ` +
          `después de ${attempts} intentos (${result.error?.code ?? result.error?.message ?? "sin detalle"}).\n` +
          "  • ¿Está corriendo el servicio PostgreSQL 16? En Windows: " +
          "`Get-Service *postgres*` y `Start-Service postgresql-x64-16`.\n" +
          "  • Revisa TEST_DATABASE_URL en .env y que la base `" +
          `${target.database}` +
          "` exista.\n" +
          "  • La suite e2e no se ejecuta sin base de datos: se aborta a propósito " +
          "para no reportar falsos positivos.",
        EXIT_NO_DB,
      );
    }
    await new Promise((resolve) => setTimeout(resolve, delayMs));
  }
}

function runNodeScript(scriptPath, scriptArgs, env, label) {
  log(`${label}…`);
  const result = spawnSync(process.execPath, [scriptPath, ...scriptArgs], {
    cwd: projectRoot,
    env,
    stdio: "inherit",
  });

  if (result.error) {
    fail(`${label} no pudo ejecutarse: ${result.error.message}`);
  }
  if (result.status !== 0) {
    fail(
      `${label} falló con código ${result.status}. ` +
        "Revisa la salida anterior; si menciona P1001/ECONNREFUSED es un problema de conexión " +
        "a PostgreSQL, no de la suite de pruebas.",
    );
  }
}

async function cleanupTestArtifacts(target) {
  // `@prisma/client` se resuelve desde el proyecto; `datasourceUrl` garantiza
  // que la limpieza apunta a la base de pruebas y nunca a la de desarrollo.
  const { PrismaClient } = await import("@prisma/client");
  const prisma = new PrismaClient({ datasourceUrl: target.url });

  // Correos de las cuentas de prueba involucradas en los specs de autenticación.
  const testEmails = [
    process.env.ADMIN_EMAIL,
    process.env.TEST_ADMIN_EMAIL,
  ].filter(Boolean);

  try {
    const calculators = await prisma.calculator.deleteMany({
      where: { slug: { startsWith: "e2e-" } },
    });
    const categories = await prisma.category.deleteMany({
      where: { slug: { startsWith: "e2e-" } },
    });
    const audits = await prisma.auditLog.deleteMany({
      where: { resourceId: { startsWith: "e2e-" } },
    });
    const sessions = await prisma.session.deleteMany({});
    const attempts = await prisma.loginAttempt.deleteMany({
      where: { email: { in: testEmails } },
    });
    const searches = await prisma.searchLog.deleteMany({
      where: { query: { startsWith: "e2e-" } },
    });

    log(
      `limpieza: ${calculators.count} calculadoras e2e, ${categories.count} categorías e2e, ` +
        `${audits.count} auditorías e2e, ${sessions.count} sesiones, ${attempts.count} intentos de login, ` +
        `${searches.count} búsquedas e2e eliminadas`,
    );

    const counts = {
      calculadoras: await prisma.calculator.count(),
      categorias: await prisma.category.count(),
      usuarios: await prisma.user.count(),
      parametrosVerificados: await prisma.legalParameterVersion.count({
        where: { status: "VERIFIED" },
      }),
    };

    log(`resumen: ${JSON.stringify(counts)}`);

    if (counts.calculadoras === 0 || counts.usuarios === 0) {
      fail(
        "La base de pruebas quedó vacía (0 calculadoras o 0 usuarios). " +
          "El seed no se aplicó correctamente; los specs e2e fallarían por falta de datos reales.",
      );
    }
  } finally {
    await prisma.$disconnect();
  }
}

async function main() {
  const rawUrl = process.env.TEST_DATABASE_URL?.trim();
  if (!rawUrl) {
    fail(
      "Falta TEST_DATABASE_URL en el archivo .env. " +
        "La suite e2e necesita una base PostgreSQL exclusiva de pruebas " +
        "(ver docs/DATABASE.md y .env.example).",
    );
  }

  const target = parseTestUrl(rawUrl);
  log(`destino: ${describeTarget(target)}`);

  await waitForDatabase(target);
  log(`PostgreSQL responde en ${target.host}:${target.port}`);

  if (onlyCheck) {
    log("comprobación de disponibilidad correcta (--check); no se migra nada");
    return;
  }

  const childEnv = {
    ...process.env,
    DATABASE_URL: target.url,
    // El seed crea el usuario EDITOR de pruebas solo fuera de producción.
    NODE_ENV: "test",
    SEED_TEST_ADMIN: process.env.SEED_TEST_ADMIN ?? "true",
    NEXT_TELEMETRY_DISABLED: "1",
  };

  const prismaCli = path.join(projectRoot, "node_modules/prisma/build/index.js");
  const tsxCli = path.join(projectRoot, "node_modules/tsx/dist/cli.mjs");
  if (!existsSync(prismaCli)) {
    fail(
      "No se encontró el CLI de Prisma (node_modules/prisma/build/index.js). " +
        "Ejecuta `pnpm install` en el proyecto antes de las pruebas e2e.",
    );
  }

  runNodeScript(prismaCli, ["migrate", "deploy"], childEnv, "prisma migrate deploy");

  if (!skipSeed) {
    if (!existsSync(tsxCli)) {
      fail(
        "No se encontró tsx (node_modules/tsx/dist/cli.mjs), necesario para ejecutar prisma/seed.ts.",
      );
    }
    runNodeScript(tsxCli, ["prisma/seed.ts"], childEnv, "seed de la base de pruebas");
  }

  await cleanupTestArtifacts(target);
  log("base de pruebas lista");
}

main().catch((error) => {
  console.error(
    `\n[setup-test-db] ✖ Error inesperado: ${
      error instanceof Error ? error.stack ?? error.message : String(error)
    }\n`,
  );
  process.exit(1);
});
