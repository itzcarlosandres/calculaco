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
 *   4. **Congela el build**: copia `.next` (sin `standalone`, `cache` ni `dev`)
 *      a `test-results/e2e-server/` y arranca el servidor **desde esa copia**,
 *      con `node_modules` enlazado por junction al del proyecto.
 *
 * Motivo del paso 4: en este proyecto varios agentes comparten `.next`. Si
 * alguien recompila durante la suite, el servidor sirve HTML de un build y
 * chunks de otro (assets con HTTP 500, CSS ausente, canonical con otro dominio).
 * Con la copia congelada la ejecución es reproduccible.
 *
 * Variables de entorno opcionales:
 *   E2E_PORT=3201        puerto a usar.
 *   E2E_SKIP_BUILD=1     reutiliza la copia congelada existente (iteración local,
 *                        nunca para la ejecución de evidencia).
 *   E2E_SKIP_DB_SETUP=1  omite migraciones/seed (la base ya está lista).
 */

import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { cpSync, existsSync, mkdirSync, rmSync, symlinkSync } from "node:fs";
import os from "node:os";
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
/**
 * El build congelado vive **fuera del proyecto**: el `tsconfig.json` incluye
 * todos los `.ts` del árbol, así que una copia dentro de `test-results/` metería
 * los `.ts` del build en el typecheck de Next y rompería el siguiente build.
 */
const SERVER_DIR = path.join(os.tmpdir(), "calculaco-e2e-server");
const SERVER_NEXT = path.join(SERVER_DIR, ".next");

const skipBuild = process.env.E2E_SKIP_BUILD === "1";
const skipDbSetup = process.env.E2E_SKIP_DB_SETUP === "1";
/**
 * `E2E_SERVE_IN_PLACE=1` sirve directamente el `.next` del proyecto en lugar de
 * la copia congelada.
 *
 * Se añadió porque en Windows la copia congelada es frágil: los "external
 * modules" de Turbopack viven en `.next/node_modules` como enlaces simbólicos y,
 * al dereferenciarlos, sus `require` relativos (`@prisma/client` →
 * `.prisma/client/default`) dejan de resolverse. Es seguro usarlo cuando nadie
 * más compila durante la ejecución (caso del cierre del proyecto).
 */
const serveInPlace = process.env.E2E_SERVE_IN_PLACE === "1";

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

// Todo el proceso (y sus hijos: migraciones, seed, build) usa la base de
// pruebas. Next carga `.env` con semántica "no sobrescribir", así que estas
// variables tienen prioridad sobre las del archivo.
Object.assign(process.env, {
  DATABASE_URL: testDatabaseUrl,
  NEXT_PUBLIC_SITE_URL: BASE_URL,
  AUTH_URL: BASE_URL,
  AUTH_TRUST_HOST: "true",
  NODE_ENV: "production",
  NEXT_TELEMETRY_DISABLED: "1",
  PORT: String(PORT),
  HOSTNAME: HOST,
});

function runStep(label, scriptPath, scriptArgs) {
  log(`${label}…`);
  const result = spawnSync(process.execPath, [scriptPath, ...scriptArgs], {
    cwd: projectRoot,
    env: process.env,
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
// 3. Copia congelada del build
// ---------------------------------------------------------------------------
/** Directorios de `.next` que no se copian: son caché o salidas de build/dev. */
const SKIPPED_NEXT_DIRS = new Set(["standalone", "cache", "dev"]);

function snapshotBuild() {
  const sourceNext = path.join(projectRoot, ".next");
  if (!existsSync(path.join(sourceNext, "BUILD_ID"))) {
    fail("`.next/BUILD_ID` no existe: el build no terminó correctamente.");
  }

  log(`congelando build en ${SERVER_DIR}…`);
  rmSync(SERVER_DIR, { recursive: true, force: true });
  mkdirSync(SERVER_NEXT, { recursive: true });

  // `dereference: true` es obligatorio en Windows: `.next/node_modules` contiene
  // enlaces simbólicos del trazado de Next (p. ej. @prisma/client) y crear
  // symlinks requiere privilegios elevados (EPERM). Al dereferenciar se copian
  // como archivos reales y el build congelado queda autocontenido.
  cpSync(sourceNext, SERVER_NEXT, {
    recursive: true,
    dereference: true,
    filter: (source) => {
      const relative = path.relative(sourceNext, source);
      if (!relative) return true;
      const top = relative.split(path.sep)[0];
      return !SKIPPED_NEXT_DIRS.has(top);
    },
  });

  // `next start` en el directorio congelado necesita la configuración del
  // proyecto (p. ej. `poweredByHeader`, cabeceras) y su `package.json`.
  cpSync(path.join(projectRoot, "next.config.ts"), path.join(SERVER_DIR, "next.config.ts"));
  cpSync(path.join(projectRoot, "package.json"), path.join(SERVER_DIR, "package.json"));

  // El proyecto no tiene `public/`, pero si algún workstream la añade debe
  // servirse igual.
  const publicDir = path.join(projectRoot, "public");
  if (existsSync(publicDir)) {
    cpSync(publicDir, path.join(SERVER_DIR, "public"), { recursive: true });
  }

  // `node_modules` se enlaza (junction) para no copiar cientos de MB y para
  // resolver las dependencias internas de Next.
  symlinkSync(
    path.join(projectRoot, "node_modules"),
    path.join(SERVER_DIR, "node_modules"),
    "junction",
  );

  log("build congelado (inmune a recompilaciones concurrentes de .next)");
}

if (serveInPlace) {
  log("E2E_SERVE_IN_PLACE=1: se sirve el .next del proyecto (sin copia congelada)");
} else if (!skipBuild || !existsSync(path.join(SERVER_NEXT, "BUILD_ID"))) {
  snapshotBuild();
} else {
  log("E2E_SKIP_BUILD=1: se reutiliza la copia congelada existente");
}

// ---------------------------------------------------------------------------
// 4. Servidor de Next en este proceso, apuntando a la copia congelada
// ---------------------------------------------------------------------------
const requireFromProject = createRequire(path.join(projectRoot, "package.json"));

async function main() {
  let startServer;
  try {
    ({ startServer } = requireFromProject("next/dist/server/lib/start-server"));
  } catch (error) {
    fail(
      `No se pudo cargar el servidor de Next: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }

  log(`arrancando Next en ${BASE_URL} (NODE_ENV=${process.env.NODE_ENV})`);

  startServer({
    dir: serveInPlace ? projectRoot : SERVER_DIR,
    isDev: false,
    hostname: HOST,
    port: PORT,
    keepAliveTimeout: 65_000,
  })
    .then(() => log(`listo: ${BASE_URL}`))
    .catch((error) => {
      console.error(
        `\n[e2e-server] ✖ El servidor no pudo arrancar: ${
          error instanceof Error ? error.stack ?? error.message : String(error)
        }\n` +
          "  • Si es EADDRINUSE, queda un servidor de una ejecución anterior: " +
          `cierra el proceso que ocupa el puerto ${PORT}.\n`,
      );
      process.exit(1);
    });

  // El handle del servidor mantiene vivo el proceso; Playwright lo termina al
  // acabar la ejecución.
  await new Promise(() => {});
}

main().catch((error) => {
  console.error(
    `\n[e2e-server] ✖ Error inesperado: ${
      error instanceof Error ? error.stack ?? error.message : String(error)
    }\n`,
  );
  process.exit(1);
});
