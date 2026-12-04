import type { NextConfig } from "next";

/**
 * Decisión de arquitectura: se desactiva Cache Components (PPR) y Partial
 * Prefetching para usar el modelo de caché/ISR clásico del App Router
 * (`export const revalidate`, `revalidatePath`, `unstable_cache`).
 *
 * Motivo: el panel administrativo depende de datos por petición y de cookies de
 * sesión; el modelo estricto obliga a envolver cada lectura dinámica en
 * <Suspense>, lo que multiplica el riesgo de bloqueos de prerender en un
 * proyecto de este tamaño. La documentación de referencia está en
 * node_modules/next/dist/docs/app/guides/caching-without-cache-components.md.
 */
const nextConfig: NextConfig = {
  cacheComponents: false,
  partialPrefetching: false,
  reactStrictMode: true,
  poweredByHeader: false,
  output: "standalone",
  experimental: {
    // La biblioteca multimedia permite archivos de hasta 10 MB; el límite por
    // defecto de Server Actions (1 MB) los rechazaría antes de validar.
    serverActions: { bodySizeLimit: "12mb" },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
