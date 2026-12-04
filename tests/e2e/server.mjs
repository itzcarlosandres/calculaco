#!/usr/bin/env node
/**
 * Wrapper que arranca el servidor de producción para Playwright en el puerto
 * 3201 usando la base `calculaco_test`.
 *
 * ¿Por qué un wrapper y no un `command` con variables en línea?
 * `webServer` de Playwright ejecuta el comando en un proceso hijo con su propio
 * entorno; un `$env:DATABASE_URL` de la sesión de PowerShell no se propaga de
 * forma fiable y, en Windows, encadenar `set VAR=... && next build` dentro de
 * `command` es frágil. Aquí se resuelve en Node:
 *
 *   1. Lee `.env` y valida `TEST_DATABASE_URL`.
 *   2. Ejecuta `scripts/setup-test-db.mjs` (migraciones + seed + limpieza de
 *      artefactos) con `DATABASE_URL` apuntando a la base de pruebas. Se hace
 *      **antes del build** porque `next build` prerenderiza páginas leyendo la
 *      base (catálogo, calculadoras, sitemap).
 *   3. `next build` con la misma `DATABASE_URL` y `NEXT_PUBLIC_SITE_URL`
 *      apuntando a `http://127.0.0.1:3201` (canonical, sitemap y JSON-LD).
 *   4. **Copia el build standalone a `test-results/e2e-server/` y arranca desde
 *      ahí** (`node server.js`). Motivo: en este proyecto varios agentes
 *      comparten `.next`; si alguien recompila mientras corre la suite, el
 *      servidor serviría HTML de un build y chunks de otro (assets 500 y CSS
 *      ausente). Con la copia aislada, la ejecución queda inmune a builds
 *      concurrentes.
 *
 * Variables de entorno opcionales:
 *   E2E_PORT=3201        puerto a usar.
 *   E2E_SKIP_BUILD=1     reutiliza la copia/`.next` existente (iteración local,
 *                        nunca para la ejecución de evidencia).
 *   E2E_SKIP_DB_SETUP=1  omite migraciones/seed (la base ya está lista).
 */

import { spawn, spawnSync } from "node:child_process";
import { cpSync, existsSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import dotenv from "dotenv";

const projectRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
);

dotenv.config({ path: path.join(projectRoot, ".env"), quiet: true });

const HOST = "127.0.0.1";
const PORT = Number(process.env.E2E_PORT ?? "3201");
const BASE_URL = `http://${HOST}:${PORT}`;
const NEXT_BIN = path.join(projectRoot, "node_modules/next/dist/bin/next");
const SERVER_DIR = path.join(projectRoot, "test-results", "e2e-server");

const skipBuild = process.env.E2E_SKIP_BUILD === "1";
const skipDbSetup = process.env.E2E_SKIP_DB_SETUP === "1";

function log(message) {
  console.log(`[e2e-server] ${message}`);
}

function fail(message) {
  console.error(`\n[e2e-server] ✖ ${message}\n`);
  process.exit(1);
}

const testDatabaseUrl = process.env.TEST_DATABASE_URL?.trim();
if (!testDatabaseUrl) {
  fail(
    "Falta TEST_DATABASE_URL en .env. El servidor de pruebas e2e se niega a " +
      "arrancar contra la base de desarrollo.",
  );
}

// A partir de aquí, todo proceso hijo (migraciones, seed, build, servidor) usa
// la base de pruebas. Next carga `.env` con semántica "no sobrescribir", así que
// estas variables tienen prioridad.
const SERVER_ENV = {
  ...process.env,
  DATABASE_URL: testDatabaseUrl,
  NEXT_PUBLIC_SITE_URL: BASE_URL,
  AUTH_URL: BASE_URL,
  AUTH_TRUST_HOST: "true",
  NODE_ENV: "production",
  NEXT_TELEMETRY_DISABLED: "1",
  PORT: String(PORT),
  HOSTNAME: HOST,
};

function runStep(label, scriptPath, scriptArgs) {
  log(`${label}…`);
  const result = spawnSync(process.execPath, [scriptPath, ...scriptArgs], {
    cwd: projectRoot,
    env: SERVER_ENV,
    stdio: "inherit",
  });

  if (result.error) {
    fail(`${label} no pudo ejecutarse: ${result.error.message}`);
  }
  if (result.status !== 0) {
    fail(
      `${label} falló (código ${result.status}). ` +
        (label.includes("build")
          ? "Si el error proviene de archivos de otros workstreams en curso, " +
            "espera a que el build esté verde y reintenta; NO se corrige aquí."
          : "Revisa la salida anterior."),
    );
  }
}

// ---------------------------------------------------------------------------
// 1. Base de datos de pruebas
// ---------------------------------------------------------------------------
if (!skipDbSetup) {
  runStep(
    "preparando la base de pruebas",
    path.join(projectRoot, "scripts/setup-test-db.mjs"),
    [],
  );
} else {
  log("E2E_SKIP_DB_SETUP=1: se omite migrate deploy + seed");
}

// ---------------------------------------------------------------------------
// 2. Build de producción
// ---------------------------------------------------------------------------
if (!existsSync(NEXT_BIN)) {
  fail("No se encontró Next (node_modules/next/dist/bin/next). Ejecuta `pnpm install`.");
}

if (!skipBuild) {
  runStep(
    "next build (producción, DATABASE_URL=calculaco_test)",
    NEXT_BIN,
    ["build"],
  );
} else {
  log("E2E_SKIP_BUILD=1: se reutiliza el build existente");
}

// ---------------------------------------------------------------------------
// 3. Copia aislada del build standalone
// ---------------------------------------------------------------------------
function prepareIsolatedServer() {
  const standalone = path.join(projectRoot, ".next/standalone");
  if (!existsSync(path.join(standalone, "server.js"))) {
    fail(
      "No existe `.next/standalone/server.js`. Revisa que `next.config.ts` use " +
        "`output: \"standalone\"` y que el build haya terminado.",
    );
  }

  log(`copiando build aislado a ${SERVER_DIR}…`);
  rmSync(SERVER_DIR, { recursive: true, force: true });
  cpSync(standalone, SERVER_DIR, { recursive: true });

  // El standalone incluye una copia de `.env` (con DATABASE_URL de desarrollo):
  // se elimina para que jamás pueda apuntar a otra base que no sea la de test.
  rmSync(path.join(SERVER_DIR, ".env"), { force: true });

  // Next no copia `static/` en standalone; sin esto el sitio arrancaría sin CSS
  // ni JavaScript.
  cpSync(
    path.join(projectRoot, ".next/static"),
    path.join(SERVER_DIR, ".next/static"),
    { recursive: true },
  );

  const publicDir = path.join(projectRoot, "public");
  if (existsSync(publicDir)) {
    cpSync(publicDir, path.join(SERVER_DIR, "public"), { recursive: true });
  }

  log("copia aislada lista (inmune a recompilaciones concurrentes de .next)");
}

prepareIsolatedServer();

// ---------------------------------------------------------------------------
// 4. Servidor standalone
// ---------------------------------------------------------------------------
log(`arrancando Next en ${BASE_URL} (NODE_ENV=production, build aislado)`);

const child = spawn(
  process.execPath,
  [path.join(SERVER_DIR, "server.js")],
  {
    cwd: SERVER_DIR,
    env: SERVER_ENV,
    stdio: "inherit",
  },
);

child.on("exit", (code, signal) => {
  if (signal) {
    log(`servidor terminado por señal ${signal}`);
    process.exit(0);
  }
  if (code && code !== 0) {
    console.error(
      `\n[e2e-server] ✖ El servidor terminó con código ${code}. ` +
        "Si menciona EADDRINUSE, hay otro proceso ocupando el puerto " +
        `${PORT}.\n`,
    );
  }
  process.exit(code ?? 0);
});

child.on("error", (error) => {
  fail(`No se pudo arrancar el servidor: ${error.message}`);
});

for (const signal of ["SIGINT", "SIGTERM", "SIGBREAK", "SIGHUP"]) {
  process.on(signal, () => {
    child.kill("SIGTERM");
  });
}

process.on("exit", () => {
  if (!child.killed) child.kill("SIGTERM");
});
