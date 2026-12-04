import path from "node:path";

import dotenv from "dotenv";

/**
 * Carga determinista del entorno para los specs de Playwright.
 *
 * Playwright no lee `.env` por sí mismo, y los workers no heredan variables que
 * se hayan definido solo en la terminal. Este módulo carga `.env` desde la raíz
 * del proyecto (Playwright se ejecuta con `cwd` = raíz) sin sobrescribir nada de
 * lo que ya exista en el entorno. Así las credenciales de prueba nunca se
 * escriben en el código: se leen de `process.env`.
 */
const envPath = path.join(process.cwd(), ".env");
dotenv.config({ path: envPath, quiet: true });

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(
      `Falta la variable ${name} en .env. ` +
        "La suite e2e necesita credenciales reales de la base de pruebas " +
        "(el seed las crea a partir de ADMIN_EMAIL/ADMIN_PASSWORD y TEST_ADMIN_EMAIL/TEST_ADMIN_PASSWORD).",
    );
  }
  return value;
}

export const e2eEnv = {
  /**
   * URL base del servidor de pruebas. Playwright ya aplica `use.baseURL`; se
   * expone aquí para aserciones de URLs absolutas (canonical, sitemap, JSON-LD).
   */
  baseUrl: process.env.E2E_BASE_URL?.trim() ?? "http://127.0.0.1:3201",

  /** Superadministrador del seed (`SUPERADMIN`, todos los permisos). */
  adminEmail: required("ADMIN_EMAIL"),
  adminPassword: required("ADMIN_PASSWORD"),

  /** Usuario EDITOR del seed: sin `user.view`, sirve para verificar el RBAC. */
  editorEmail: required("TEST_ADMIN_EMAIL"),
  editorPassword: required("TEST_ADMIN_PASSWORD"),

  /** Base de datos de pruebas (para aserciones puntuales y limpieza). */
  testDatabaseUrl: required("TEST_DATABASE_URL"),
} as const;
