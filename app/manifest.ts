import type { MetadataRoute } from "next";

/**
 * Manifest del PWA.
 *
 * CalculaCO es instalable y funciona sin conexión para las calculadoras ya
 * visitadas: los motores son deterministas, así que el cálculo puede ejecutarse
 * en el dispositivo cuando falla la red (ver `features/calculators/offline-compute.ts`).
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "CalculaCO — Calculadoras para Colombia",
    short_name: "CalculaCO",
    description:
      "Calculadoras laborales, financieras y tributarias con parámetros oficiales verificados. Calcula fácil. Decide mejor.",
    id: "/",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait-primary",
    lang: "es-CO",
    dir: "ltr",
    background_color: "#F8FAFC",
    theme_color: "#2563EB",
    categories: ["finance", "productivity", "utilities"],
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    shortcuts: [
      {
        name: "Buscar una calculadora",
        short_name: "Buscar",
        url: "/buscar",
        description: "Busca entre las 37 calculadoras y las guías del sitio",
      },
      {
        name: "Ver calculadoras",
        short_name: "Calculadoras",
        url: "/calculadoras",
        description: "Catálogo completo por categoría",
      },
      {
        name: "Valores legales del año",
        short_name: "Valores",
        url: "/valores-legales",
        description: "Salario mínimo, UVT, auxilio de transporte y recargos",
      },
    ],
  };
}
