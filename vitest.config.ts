import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

/**
 * Pruebas unitarias: motores de cálculo, utilidades, permisos, cifrado,
 * selección de parámetros y servicios que no requieren navegador.
 *
 * Las pruebas de integración contra PostgreSQL usan `TEST_DATABASE_URL` y se
 * ejecutan con `pnpm test` cuando la base de pruebas está disponible.
 */
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["tests/unit/**/*.test.ts"],
    exclude: ["tests/e2e/**", "node_modules/**"],
    reporters: ["default"],
    testTimeout: 20_000,
    hookTimeout: 30_000,
  },
});
