/**
 * Indicadores económicos del sitio.
 *
 * Se siembran las definiciones con fuente, sin valores: los valores solo se
 * registran cuando se corroboran contra la fuente oficial (Banco de la República,
 * DANE, DIAN). El sitio muestra el estado "pendiente de actualización" hasta
 * entonces; nunca inventa cifras.
 */

export type SeedIndicator = {
  key: string;
  name: string;
  unit: string;
  description: string;
  sourceName: string;
  sourceUrl: string;
  sortOrder: number;
};

export const indicators: SeedIndicator[] = [
  {
    key: "trm",
    name: "Tasa representativa del mercado (TRM)",
    unit: "COP por USD",
    description:
      "Precio oficial del dólar estadounidense en pesos colombianos, certificado por la Superintendencia Financiera.",
    sourceName: "Banco de la República / Superintendencia Financiera",
    sourceUrl: "https://www.banrep.gov.co/es/estadisticas/trm",
    sortOrder: 1,
  },
  {
    key: "ipc-anual",
    name: "Inflación anual (IPC)",
    unit: "%",
    description:
      "Variación anual del índice de precios al consumidor para el total nacional.",
    sourceName: "DANE",
    sourceUrl: "https://www.dane.gov.co/index.php/estadisticas-por-tema/precios-y-costos/indice-de-precios-al-consumidor-ipc",
    sortOrder: 2,
  },
  {
    key: "ipc-mensual",
    name: "Inflación mensual (IPC)",
    unit: "%",
    description: "Variación mensual del índice de precios al consumidor.",
    sourceName: "DANE",
    sourceUrl: "https://www.dane.gov.co/index.php/estadisticas-por-tema/precios-y-costos/indice-de-precios-al-consumidor-ipc",
    sortOrder: 3,
  },
  {
    key: "uvt",
    name: "Unidad de valor tributario (UVT)",
    unit: "COP",
    description:
      "Unidad de medida tributaria fijada anualmente por la DIAN. También existe como parámetro legal para las calculadoras.",
    sourceName: "DIAN",
    sourceUrl: "https://www.dian.gov.co",
    sortOrder: 4,
  },
];
