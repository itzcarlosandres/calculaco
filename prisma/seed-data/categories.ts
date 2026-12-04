import type { CategoryKind } from "@prisma/client";

/**
 * Categorías sembradas inicialmente. Las de calculadoras coinciden con
 * `CALCULATOR_CATEGORIES` (calculators/types.ts); las de blog son editoriales.
 */

export type SeedCategory = {
  slug: string;
  name: string;
  description: string;
  icon: string;
  color: string;
  kind: CategoryKind;
  order: number;
  seoTitle: string;
  seoDescription: string;
};

export const categories: SeedCategory[] = [
  {
    slug: "laboral",
    name: "Laboral",
    description:
      "Calculadoras de nómina, prestaciones sociales, aportes y recargos para trabajadores y empleadores en Colombia.",
    icon: "Briefcase",
    color: "#2563EB",
    kind: "CALCULATOR",
    order: 1,
    seoTitle: "Calculadoras laborales en Colombia",
    seoDescription:
      "Calcula liquidación, prima, cesantías, vacaciones, horas extras, recargos y aportes con parámetros legales vigentes en Colombia.",
  },
  {
    slug: "financiera",
    name: "Financiera",
    description:
      "Herramientas para créditos, intereses, ahorro, inversión, tasas y conversiones financieras.",
    icon: "Landmark",
    color: "#16A34A",
    kind: "CALCULATOR",
    order: 2,
    seoTitle: "Calculadoras financieras en Colombia",
    seoDescription:
      "Simula créditos, cuotas, intereses, ahorro y rentabilidad con fórmulas verificables y resultados detallados.",
  },
  {
    slug: "tributaria",
    name: "Tributaria",
    description:
      "IVA, GMF, UVT y retenciones con valores oficiales y vigencias identificadas.",
    icon: "Receipt",
    color: "#F59E0B",
    kind: "CALCULATOR",
    order: 3,
    seoTitle: "Calculadoras tributarias en Colombia",
    seoDescription:
      "Calcula IVA, GMF (4x1000), conversiones de UVT y retenciones con la normativa tributaria colombiana.",
  },
  {
    slug: "herramientas",
    name: "Herramientas",
    description:
      "Fechas, edad, días hábiles, festivos colombianos y conversiones de unidades.",
    icon: "Wrench",
    color: "#64748B",
    kind: "CALCULATOR",
    order: 4,
    seoTitle: "Herramientas y conversores útiles",
    seoDescription:
      "Calcula edad, días entre fechas, días hábiles, festivos de Colombia y convierte unidades.",
  },
  {
    slug: "guias-laborales",
    name: "Guías laborales",
    description:
      "Artículos explicativos sobre prestaciones, contratos, nómina y derechos laborales.",
    icon: "BookOpen",
    color: "#2563EB",
    kind: "BLOG",
    order: 5,
    seoTitle: "Guías laborales en Colombia",
    seoDescription:
      "Explicaciones prácticas sobre liquidaciones, prestaciones sociales, horas extras y contratos de trabajo.",
  },
  {
    slug: "finanzas-personales",
    name: "Finanzas personales",
    description:
      "Contenido sobre crédito, ahorro, inversión y planeación financiera para hogares colombianos.",
    icon: "PiggyBank",
    color: "#16A34A",
    kind: "BLOG",
    order: 6,
    seoTitle: "Finanzas personales en Colombia",
    seoDescription:
      "Aprende a comparar créditos, calcular intereses y organizar tus finanzas con ejemplos numéricos.",
  },
  {
    slug: "impuestos",
    name: "Impuestos",
    description:
      "Guías sobre IVA, GMF, UVT y obligaciones tributarias de personas naturales.",
    icon: "FileText",
    color: "#F59E0B",
    kind: "BLOG",
    order: 7,
    seoTitle: "Guías de impuestos en Colombia",
    seoDescription:
      "Entiende el IVA, el 4x1000, la UVT y la retención en la fuente con explicaciones claras.",
  },
];
