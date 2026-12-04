/**
 * Ubicaciones publicitarias. Todas se siembran DESACTIVADAS: la publicidad solo
 * se activa cuando exista Publisher ID, unidades creadas, consentimiento
 * implementado y CMP certificada cuando sea exigible (docs/SECURITY.md y
 * docs/ADR-publicidad.md).
 */

export type SeedAdPlacement = {
  key: string;
  name: string;
  position: string;
  format: string;
  showOnHome: boolean;
  showOnCalculators: boolean;
  showOnArticles: boolean;
};

export const adPlacements: SeedAdPlacement[] = [
  {
    key: "after-intro",
    name: "Después de la introducción",
    position: "after-intro",
    format: "auto",
    showOnHome: false,
    showOnCalculators: true,
    showOnArticles: true,
  },
  {
    key: "between-sections",
    name: "Entre secciones de contenido",
    position: "between-sections",
    format: "auto",
    showOnHome: true,
    showOnCalculators: false,
    showOnArticles: true,
  },
  {
    key: "after-result",
    name: "Después del resultado de la calculadora",
    position: "after-result",
    format: "auto",
    showOnHome: false,
    showOnCalculators: true,
    showOnArticles: false,
  },
  {
    key: "sidebar-desktop",
    name: "Barra lateral (escritorio)",
    position: "sidebar-desktop",
    format: "vertical",
    showOnHome: false,
    showOnCalculators: true,
    showOnArticles: true,
  },
  {
    key: "in-article",
    name: "Dentro del artículo",
    position: "in-article",
    format: "auto",
    showOnHome: false,
    showOnCalculators: false,
    showOnArticles: true,
  },
];
