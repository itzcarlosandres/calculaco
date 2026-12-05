import { describe, expect, it } from "vitest";

import { CALCULATOR_ALIASES } from "@/calculators/search-aliases";
import { REGISTERED_SLUGS } from "@/calculators/registry";
import { rankEntries, type SearchEntry } from "@/services/search/index.service";

const entries: SearchEntry[] = [
  {
    id: "1",
    type: "calculadora",
    slug: "liquidacion-laboral",
    title: "Calculadora de liquidación laboral",
    description: "Calcula cesantías, prima, vacaciones e indemnización.",
    href: "/calculadoras/laboral/liquidacion-laboral",
    keywords: CALCULATOR_ALIASES["liquidacion-laboral"]?.join(" ") ?? "",
  },
  {
    id: "2",
    type: "calculadora",
    slug: "prima-de-servicios",
    title: "Calculadora de prima de servicios",
    description: "Prima semestral proporcional a los días trabajados.",
    href: "/calculadoras/laboral/prima-de-servicios",
    keywords: "aguinaldo prima de navidad",
  },
  {
    id: "3",
    type: "calculadora",
    slug: "iva",
    title: "Calculadora de IVA",
    description: "Agrega o extrae el IVA de cualquier valor.",
    href: "/calculadoras/tributaria/iva",
    keywords: "impuesto valor agregado",
  },
  {
    id: "4",
    type: "articulo",
    slug: "que-es-la-uvt",
    title: "Qué es la UVT y para qué sirve",
    description: "Explicación de la unidad de valor tributario.",
    href: "/blog/que-es-la-uvt",
    keywords: "",
  },
  {
    id: "5",
    type: "pagina",
    slug: "privacidad",
    title: "Política de privacidad",
    description: "Tratamiento de datos personales.",
    href: "/paginas/privacidad",
    keywords: "",
  },
];

describe("ranking de búsqueda", () => {
  it("ignora tildes y mayúsculas", () => {
    const hits = rankEntries(entries, "LIQUIDACION");
    expect(hits[0]?.slug).toBe("liquidacion-laboral");
  });

  it("encuentra calculadoras por sinónimo (aguinaldo → prima)", () => {
    const hits = rankEntries(entries, "aguinaldo");
    expect(hits[0]?.slug).toBe("prima-de-servicios");
  });

  it("exige que estén todas las palabras de la consulta", () => {
    expect(rankEntries(entries, "prima servicios")[0]?.slug).toBe("prima-de-servicios");
    expect(rankEntries(entries, "prima iva")).toHaveLength(0);
  });

  it("prioriza coincidencia en título sobre descripción", () => {
    const hits = rankEntries(entries, "iva");
    expect(hits[0]?.slug).toBe("iva");
  });

  it("encuentra artículos y páginas", () => {
    expect(rankEntries(entries, "uvt")[0]?.slug).toBe("que-es-la-uvt");
    expect(rankEntries(entries, "privacidad")[0]?.slug).toBe("privacidad");
  });

  it("filtra por tipo de contenido", () => {
    const onlyCalculators = rankEntries(entries, "uvt", { types: ["calculadora"] });
    expect(onlyCalculators.every((hit) => hit.type === "calculadora")).toBe(true);

    const onlyPages = rankEntries(entries, "privacidad", { types: ["pagina"] });
    expect(onlyPages).toHaveLength(1);
  });

  it("respeta el límite de resultados", () => {
    expect(rankEntries(entries, "calculadora", { limit: 2 })).toHaveLength(2);
  });

  it("devuelve vacío para consultas sin coincidencia o vacías", () => {
    expect(rankEntries(entries, "xyz")).toHaveLength(0);
    expect(rankEntries(entries, "")).toHaveLength(0);
    expect(rankEntries(entries, "   ")).toHaveLength(0);
  });
});

describe("sinónimos del catálogo", () => {
  it("solo declara alias de calculadoras registradas", () => {
    const registered = new Set(REGISTERED_SLUGS);
    const unknown = Object.keys(CALCULATOR_ALIASES).filter((slug) => !registered.has(slug));
    expect(unknown).toEqual([]);
  });

  it("las 37 calculadoras tienen sinónimos declarados", () => {
    const missing = REGISTERED_SLUGS.filter((slug) => !CALCULATOR_ALIASES[slug]?.length);
    expect(missing).toEqual([]);
  });
});
