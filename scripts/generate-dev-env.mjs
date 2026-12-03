#!/usr/bin/env node
/**
 * Utilidad de desarrollo: genera `.env` local con secretos aleatorios.
 * No se ejecuta en producción ni se versiona el resultado (`.env` está ignorado).
 *
 * Uso: node scripts/generate-dev-env.mjs [--force]
 */
import { randomBytes } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";

const force = process.argv.includes("--force");
if (existsSync(".env") && !force) {
  console.error(".env ya existe. Usa --force para sobrescribirlo.");
  process.exit(1);
}

const b64 = (n) => randomBytes(n).toString("base64");
const adminPassword = `CalculaCO-Dev-${randomBytes(6).toString("hex")}!`;

const env = {
  DATABASE_URL:
    "postgresql://postgres:postgres@127.0.0.1:5432/calculaco_dev?schema=public",
  TEST_DATABASE_URL:
    "postgresql://postgres:postgres@127.0.0.1:5432/calculaco_test?schema=public",
  NODE_ENV: "development",
  NEXT_PUBLIC_SITE_URL: "http://localhost:3200",
  PORT: "3200",
  TZ: "America/Bogota",
  AUTH_SECRET: b64(32),
  AUTH_URL: "http://localhost:3200",
  AUTH_TRUST_HOST: "true",
  AUTH_SESSION_MAX_AGE: "28800",
  APP_ENCRYPTION_KEY: b64(32),
  APP_ENCRYPTION_KEY_PREVIOUS: "",
  ADMIN_EMAIL: "admin@calculaco.local",
  ADMIN_PASSWORD: adminPassword,
  ADMIN_NAME: "Superadministrador",
  SEED_TEST_ADMIN: "true",
  TEST_ADMIN_EMAIL: "editor.tests@calculaco.local",
  TEST_ADMIN_PASSWORD: "Editor-Tests-2026!",
  DEEPSEEK_API_KEY: "",
  DEEPSEEK_BASE_URL: "https://api.deepseek.com",
  DEEPSEEK_MODEL: "deepseek-chat",
  MEDIA_ROOT: "./storage/media",
  BACKUP_ROOT: "./storage/backups",
  PG_DUMP_BIN: "C:\\Program Files\\PostgreSQL\\16\\bin\\pg_dump.exe",
  PG_RESTORE_BIN: "C:\\Program Files\\PostgreSQL\\16\\bin\\pg_restore.exe",
  MAIL_TRANSPORT: "console",
  MAIL_FROM: "CalculaCO <no-reply@calculaco.local>",
  GA4_MEASUREMENT_ID: "",
  ADSENSE_PUBLISHER_ID: "",
  ADSENSE_ENABLED: "false",
  GOOGLE_SEARCH_CONSOLE_SITE: "",
};

const body = Object.entries(env)
  .map(([key, value]) => `${key}=${JSON.stringify(value)}`)
  .join("\n");

writeFileSync(".env", `${body}\n`);
writeFileSync(
  ".dev-admin.txt",
  `ADMIN_EMAIL=${env.ADMIN_EMAIL}\nADMIN_PASSWORD=${adminPassword}\n`,
);

console.log("Archivo .env generado.");
console.log(`Credenciales de desarrollo en .dev-admin.txt (no versionado).`);
