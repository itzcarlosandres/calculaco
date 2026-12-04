/**
 * Entorno mínimo para las pruebas unitarias del módulo de IA.
 *
 * `lib/crypto.ts` valida el entorno de forma perezosa: estas pruebas necesitan
 * `APP_ENCRYPTION_KEY` para cifrar/descifrar la API key y `AUTH_SECRET` para las
 * utilidades de hash. No tocan la red real ni una base de datos real.
 *
 * Importar este módulo como primera sentencia de cada archivo de prueba.
 */

const testEnv: Record<string, string> = {
  DATABASE_URL:
    "postgresql://calculaco:calculaco@127.0.0.1:5432/calculaco_test?schema=public",
  AUTH_SECRET: "test-auth-secret-con-mas-de-32-caracteres-para-pruebas",
  APP_ENCRYPTION_KEY: Buffer.alloc(32, 9).toString("base64"),
  APP_ENCRYPTION_KEY_PREVIOUS: "",
  DEEPSEEK_BASE_URL: "https://api.deepseek.com",
  DEEPSEEK_MODEL: "deepseek-chat",
  NODE_ENV: "test",
};

for (const [key, value] of Object.entries(testEnv)) {
  if (!process.env[key]) process.env[key] = value;
}

export {};
