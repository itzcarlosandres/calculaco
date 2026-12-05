/**
 * Páginas públicas de valores legales por año.
 *
 * Cada entrada mapea una clave del catálogo de parámetros (`LegalParameter`) a
 * una página editorial pensada para búsquedas del tipo «salario mínimo 2026»,
 * «UVT 2026» o «auxilio de transporte 2026».
 *
 * Regla: los valores se leen SIEMPRE de la base de datos (versiones verificadas).
 * Si un año no está verificado, la página lo dice y no muestra una cifra.
 */

export type LegalValueUnit = "currency" | "percent" | "hours" | "number";

export type LegalValuePageDefinition = {
  slug: string;
  parameterKey: string;
  /** Nombre corto para tarjetas y migas. */
  name: string;
  /** Título largo del concepto legal. */
  title: string;
  /** Descripción corta (listados y metadatos). */
  description: string;
  seoDescription: string;
  unit: LegalValueUnit;
  /** Texto introductorio de la página. */
  intro: string;
  /** Por qué importa y en qué se usa. */
  whyItMatters: string;
  /** Calculadoras que usan este parámetro. */
  relatedCalculatorSlugs: string[];
  sortOrder: number;
};

export const LEGAL_VALUE_PAGES: LegalValuePageDefinition[] = [
  {
    slug: "salario-minimo",
    parameterKey: "smmlv",
    name: "Salario mínimo",
    title: "Salario mínimo mensual legal vigente (SMMLV)",
    description:
      "Valor del salario mínimo en Colombia por año, con decreto y fuente oficial.",
    seoDescription:
      "Consulta el salario mínimo en Colombia por año: valor mensual, vigencia, decreto que lo fija y fuente oficial.",
    unit: "currency",
    intro:
      "El salario mínimo mensual legal vigente (SMMLV) es la remuneración mínima que puede recibir un trabajador por una jornada completa en Colombia. Lo fija el Gobierno mediante decreto, con vigencia desde el 1 de enero de cada año.",
    whyItMatters:
      "Es la base de muchas prestaciones y aportes: prima, cesantías, intereses, aportes a seguridad social, topes de auxilio de transporte y sanciones que se expresan en salarios mínimos.",
    relatedCalculatorSlugs: [
      "salario-neto",
      "prima-de-servicios",
      "cesantias",
      "liquidacion-laboral",
      "seguridad-social",
      "aportes-independientes",
    ],
    sortOrder: 1,
  },
  {
    slug: "auxilio-de-transporte",
    parameterKey: "auxilio-transporte",
    name: "Auxilio de transporte",
    title: "Auxilio de transporte",
    description:
      "Valor mensual del auxilio de transporte en Colombia por año y su límite de acceso.",
    seoDescription:
      "Cuánto vale el auxilio de transporte en Colombia cada año, quiénes tienen derecho y desde qué salario se deja de pagar.",
    unit: "currency",
    intro:
      "El auxilio de transporte es una suma mensual que el empleador paga a los trabajadores que devengan hasta dos salarios mínimos, para cubrir el desplazamiento entre su vivienda y el trabajo. No es salario, pero sí se tiene en cuenta para calcular cesantías y prima.",
    whyItMatters:
      "Cambia cada año con el decreto de salario mínimo y tiene un límite de acceso: por encima de dos SMMLV el auxilio deja de pagarse.",
    relatedCalculatorSlugs: ["prima-de-servicios", "cesantias", "salario-neto"],
    sortOrder: 2,
  },
  {
    slug: "uvt",
    parameterKey: "uvt",
    name: "UVT",
    title: "Unidad de Valor Tributario (UVT)",
    description:
      "Valor de la UVT en Colombia por año, fijado por resolución de la DIAN.",
    seoDescription:
      "Consulta el valor de la UVT por año en Colombia, la resolución de la DIAN que la fija y para qué se usa en impuestos.",
    unit: "currency",
    intro:
      "La Unidad de Valor Tributario (UVT) es la medida de referencia que la DIAN actualiza cada año. Muchas normas tributarias expresan topes, tarifas y sanciones en UVT para que se ajusten automáticamente con la inflación.",
    whyItMatters:
      "Se usa en la tabla de retención en la fuente, en los topes de obligaciones, en sanciones y en conversiones de valores tributarios.",
    relatedCalculatorSlugs: [
      "uvt-a-pesos",
      "pesos-a-uvt",
      "retencion-en-la-fuente",
      "iva",
    ],
    sortOrder: 3,
  },
  {
    slug: "jornada-laboral",
    parameterKey: "jornada-semanal-horas",
    name: "Jornada laboral",
    title: "Jornada laboral semanal máxima",
    description:
      "Horas máximas de la jornada laboral en Colombia y su reducción gradual.",
    seoDescription:
      "Cuántas horas tiene la jornada laboral en Colombia cada año y cómo avanza la reducción gradual de la Ley 2101 de 2021.",
    unit: "hours",
    intro:
      "La jornada laboral máxima en Colombia se ha reducido de forma gradual: la Ley 2101 de 2021 fijó una disminución escalonada hasta llegar a 42 horas semanales.",
    whyItMatters:
      "Determina el valor de la hora ordinaria, el cálculo de horas extras y los recargos nocturnos, dominicales y festivos.",
    relatedCalculatorSlugs: ["valor-hora-laboral", "horas-extras", "recargos-nocturnos"],
    sortOrder: 4,
  },
  {
    slug: "recargo-nocturno",
    parameterKey: "recargo-nocturno",
    name: "Recargo nocturno",
    title: "Recargo por trabajo nocturno",
    description: "Porcentaje de recargo por trabajo nocturno en Colombia.",
    seoDescription:
      "Cuál es el recargo nocturno en Colombia, desde qué hora se considera trabajo nocturno y cómo se remunera.",
    unit: "percent",
    intro:
      "El trabajo nocturno se remunera con un recargo sobre el valor de la hora ordinaria. El porcentaje y la franja horaria están definidos por el Código Sustantivo del Trabajo y sus reformas.",
    whyItMatters:
      "Afecta directamente la nómina de quienes trabajan de noche y se combina con los recargos dominicales y festivos.",
    relatedCalculatorSlugs: ["recargos-nocturnos", "horas-extras", "valor-hora-laboral"],
    sortOrder: 5,
  },
  {
    slug: "recargo-dominical-festivo",
    parameterKey: "recargo-dominical-festivo",
    name: "Recargo dominical y festivo",
    title: "Recargo por trabajo dominical y festivo",
    description:
      "Porcentaje del recargo por trabajar domingos y festivos en Colombia.",
    seoDescription:
      "Consulta el recargo dominical y festivo vigente en Colombia, su aumento gradual y cómo se calcula.",
    unit: "percent",
    intro:
      "Trabajar un domingo o un festivo genera un recargo adicional sobre la hora ordinaria. La Ley 2466 de 2025 estableció un aumento gradual de este porcentaje.",
    whyItMatters:
      "Es uno de los conceptos que más cambia la nómina de quienes trabajan fines de semana, y se acumula con el recargo nocturno.",
    relatedCalculatorSlugs: [
      "recargos-dominicales-festivos",
      "horas-extras",
      "valor-hora-laboral",
    ],
    sortOrder: 6,
  },
  {
    slug: "iva",
    parameterKey: "iva-general",
    name: "IVA",
    title: "Tarifa general del IVA",
    description: "Tarifa general del impuesto sobre las ventas en Colombia.",
    seoDescription:
      "Cuál es la tarifa general del IVA en Colombia, su base legal y las tarifas diferenciales.",
    unit: "percent",
    intro:
      "El impuesto sobre las ventas (IVA) grava el consumo de bienes y servicios. La tarifa general está fijada en el Estatuto Tributario.",
    whyItMatters:
      "Se aplica a precios de venta y define el valor final que paga el consumidor; además existen tarifas diferenciales y bienes excluidos.",
    relatedCalculatorSlugs: ["iva", "descuentos", "porcentajes"],
    sortOrder: 7,
  },
  {
    slug: "gmf",
    parameterKey: "gmf",
    name: "GMF (4x1000)",
    title: "Gravamen a los Movimientos Financieros (GMF)",
    description: "Tarifa del 4x1000 en Colombia y sus operaciones exentas.",
    seoDescription:
      "Cuánto es el gravamen a los movimientos financieros (4x1000) en Colombia y qué operaciones están exentas.",
    unit: "percent",
    intro:
      "El gravamen a los movimientos financieros (GMF), conocido como 4x1000, se cobra sobre determinadas operaciones de dinero en el sistema financiero.",
    whyItMatters:
      "Se descuenta en cada transacción; conocer las operaciones exentas evita pagos innecesarios y permite tenerlo en cuenta al calcular un pago.",
    relatedCalculatorSlugs: ["gmf-4x1000", "iva"],
    sortOrder: 8,
  },
];

export function getLegalValueDefinition(
  slug: string,
): LegalValuePageDefinition | null {
  return LEGAL_VALUE_PAGES.find((page) => page.slug === slug) ?? null;
}

export const LEGAL_VALUE_PARAMETER_KEYS = LEGAL_VALUE_PAGES.map(
  (page) => page.parameterKey,
);

/** Página pública que documenta un parámetro legal (si existe). */
export function getLegalValuePageByParameterKey(
  parameterKey: string,
): LegalValuePageDefinition | null {
  return LEGAL_VALUE_PAGES.find((page) => page.parameterKey === parameterKey) ?? null;
}
