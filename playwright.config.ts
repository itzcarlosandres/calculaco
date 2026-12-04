import { defineConfig, devices } from "@playwright/test";

/**
 * Configuración de Playwright (pruebas e2e y medición de rendimiento).
 *
 * Cómo se aísla la base de datos
 * ------------------------------
 * `webServer` ejecuta `tests/e2e/server.mjs`, que:
 *   1. lee `TEST_DATABASE_URL` de `.env` y la exporta como `DATABASE_URL`,
 *   2. prepara `calculaco_test` con `scripts/setup-test-db.mjs`
 *      (`prisma migrate deploy` + seed + limpieza de artefactos e2e),
 *   3. compila con `next build` y arranca el servidor de producción en
 *      `http://127.0.0.1:3201`.
 *
 * No se usan variables de sesión (`$env:DATABASE_URL`) porque `webServer` corre
 * en un proceso hijo con su propio entorno; el wrapper es la única forma
 * determinista de que el build y el servidor compartan la base de pruebas.
 *
 * El `globalSetup` (`tests/e2e/global-setup.ts`) vuelve a garantizar la base
 * (migraciones + seed idempotentes), limpia artefactos y falla con mensaje claro
 * si PostgreSQL no está disponible. Se ejecuta después del `webServer`, por eso
 * la preparación previa al build vive en el wrapper.
 */

const PORT = 3201;
const BASE_URL = `http://127.0.0.1:${PORT}`;

/** En CI se permite un reintento para absorber ruido de red; en local, cero. */
const RETRIES = process.env.CI ? 1 : 0;

export default defineConfig({
  testDir: "./tests/e2e",
  testMatch: ["**/*.spec.ts"],

  /* El servidor de pruebas es único y la base es compartida: se ejecuta en serie
   * para que los specs de administración (mutaciones) no se pisen entre sí. */
  fullyParallel: false,
  workers: 1,
  retries: RETRIES,

  /* Una calculadora hace una Server Action y espera el resultado; 60 s cubre
   * también el primer render en frío de una página ISR. */
  timeout: 60_000,
  expect: { timeout: 15_000 },

  /* Los artefactos quedan en rutas ya ignoradas por git. */
  outputDir: "test-results",
  reporter: [
    ["list"],
    ["html", { outputFolder: "playwright-report", open: "never" }],
  ],

  use: {
    baseURL: BASE_URL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    video: "off",
    locale: "es-CO",
    timezoneId: "America/Bogota",
    /* El spec de la calculadora comprueba que «Copiar resultado» escribe de
     * verdad en el portapapeles; sin estos permisos Chromium rechazaría la API. */
    permissions: ["clipboard-read", "clipboard-write"],
  },

  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],

  globalSetup: "./tests/e2e/global-setup.ts",
  globalTeardown: "./tests/e2e/global-teardown.ts",

  webServer: {
    command: "node tests/e2e/server.mjs",
    /* Se comprueba un endpoint JSON real (no la home), así el "listo" no depende
     * de que existan páginas que otros workstreams aún están construyendo. */
    url: `${BASE_URL}/api/health`,
    reuseExistingServer: process.env.PW_REUSE_SERVER === "1",
    timeout: 15 * 60 * 1000,
    stdout: "pipe",
    stderr: "pipe",
  },
});
