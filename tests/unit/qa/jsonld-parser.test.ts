import { describe, expect, it } from "vitest";

import {
  breadcrumbList,
  calculatorPageNode,
  faqPageNode,
  jsonLdGraph,
  organizationNode,
  websiteNode,
} from "@/features/calculators/jsonld";

import {
  extractJsonLdScripts,
  jsonLdNodeTypes,
  jsonLdNodesByType,
  JsonLdParseError,
  parseJsonLdGraph,
  validateBreadcrumbPositions,
} from "../../e2e/jsonld-parser";

/**
 * QA del parser de JSON-LD y del contrato de datos estructurados.
 *
 * El parser es el que usan los specs e2e contra el HTML real; aquí se prueba con
 * entradas válidas e inválidas y contra la salida del generador del sitio, para
 * que un cambio en `features/calculators/jsonld.ts` rompa las pruebas en vez de
 * publicar datos estructurados inválidos en silencio.
 */

const SAMPLE_HTML = `
<!doctype html>
<html>
  <head>
    <script type="application/ld+json">{"@context":"https://schema.org","@type":"WebSite","url":"https://calculaco.co"}</script>
    <script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"WebPage","url":"https://calculaco.co/x"}]}</script>
    <script type="application/json">{"no":"es ld+json"}</script>
  </head>
  <body></body>
</html>
`;

function buildCalculatorGraph() {
  return jsonLdGraph([
    breadcrumbList([
      { name: "Inicio", url: "https://calculaco.co" },
      { name: "Calculadoras", url: "https://calculaco.co/calculadoras" },
      {
        name: "IVA",
        url: "https://calculaco.co/calculadoras/tributaria/iva",
      },
    ]),
    faqPageNode([
      { question: "¿Qué tarifa aplica?", answer: "La tarifa general es del 19 %." },
    ]),
    calculatorPageNode({
      name: "Calculadora de IVA",
      description: "Agrega o extrae el IVA.",
      url: "https://calculaco.co/calculadoras/tributaria/iva",
      lastReviewedAt: "2026-12-03",
      categoryName: "Tributaria",
    }),
  ]);
}

describe("extractJsonLdScripts", () => {
  it("extrae solo los bloques application/ld+json", () => {
    const blocks = extractJsonLdScripts(SAMPLE_HTML);
    expect(blocks).toHaveLength(2);
    expect(blocks[0]).toContain('"@type":"WebSite"');
    expect(blocks[1]).toContain('"@graph"');
  });

  it("devuelve una lista vacía si no hay datos estructurados", () => {
    expect(extractJsonLdScripts("<html><body>sin scripts</body></html>")).toEqual([]);
  });

  it("ignora bloques vacíos", () => {
    const html = '<script type="application/ld+json">   </script>';
    expect(extractJsonLdScripts(html)).toEqual([]);
  });
});

describe("parseJsonLdGraph", () => {
  it("acepta un @graph válido y expone los tipos", () => {
    const graph = parseJsonLdGraph(`{"@context":"https://schema.org","@graph":[
      {"@type":"BreadcrumbList","itemListElement":[]},
      {"@type":"WebPage","url":"https://calculaco.co/a"}
    ]}`);

    expect(graph.context).toBe("https://schema.org");
    expect(graph.nodes).toHaveLength(2);
    expect(jsonLdNodeTypes(graph)).toEqual(["BreadcrumbList", "WebPage"]);
  });

  it("acepta un nodo suelto (sin @graph)", () => {
    const graph = parseJsonLdGraph(
      '{"@context":"https://schema.org","@type":"Organization","name":"CalculaCO"}',
    );
    expect(graph.nodes).toHaveLength(1);
    expect(jsonLdNodeTypes(graph)).toEqual(["Organization"]);
  });

  it("rechaza JSON inválido", () => {
    expect(() => parseJsonLdGraph("{ no es json }")).toThrow(JsonLdParseError);
  });

  it("rechaza arreglos en la raíz", () => {
    expect(() => parseJsonLdGraph("[]")).toThrow(JsonLdParseError);
  });

  it("rechaza un @context distinto de schema.org", () => {
    expect(() =>
      parseJsonLdGraph('{"@context":"https://ejemplo.com","@graph":[{"@type":"Thing"}]}'),
    ).toThrow(/@context inesperado/);
  });

  it("rechaza un @graph vacío", () => {
    expect(() =>
      parseJsonLdGraph('{"@context":"https://schema.org","@graph":[]}'),
    ).toThrow(/vacío/);
  });

  it("rechaza nodos sin @type", () => {
    expect(() =>
      parseJsonLdGraph('{"@context":"https://schema.org","@graph":[{"name":"x"}]}'),
    ).toThrow(/no declara un @type/);
  });

  it("rechaza @context repetido dentro de un nodo del @graph", () => {
    expect(() =>
      parseJsonLdGraph(
        '{"@context":"https://schema.org","@graph":[{"@context":"https://schema.org","@type":"Thing"}]}',
      ),
    ).toThrow(/repite @context/);
  });
});

describe("contrato de JSON-LD del sitio", () => {
  it("jsonLdGraph declara un único @context y aplana los nodos", () => {
    const graph = parseJsonLdGraph(buildCalculatorGraph());

    expect(graph.context).toBe("https://schema.org");
    expect(graph.nodes).toHaveLength(3);
    expect(jsonLdNodeTypes(graph)).toEqual([
      "BreadcrumbList",
      "FAQPage",
      "WebPage",
    ]);
    for (const node of graph.nodes) {
      expect(node).not.toHaveProperty("@context");
    }
  });

  it("los breadcrumbs tienen posiciones consecutivas y URLs absolutas", () => {
    const graph = parseJsonLdGraph(buildCalculatorGraph());
    expect(() => validateBreadcrumbPositions(graph)).not.toThrow();

    const [breadcrumb] = jsonLdNodesByType(graph, "BreadcrumbList");
    const items = breadcrumb?.itemListElement as Array<{
      position: number;
      name: string;
      item: string;
    }>;
    expect(items.map((item) => item.name)).toEqual([
      "Inicio",
      "Calculadoras",
      "IVA",
    ]);
    for (const item of items) expect(item.item).toMatch(/^https:\/\//);
  });

  it("validateBreadcrumbPositions detecta posiciones incorrectas", () => {
    const graph = parseJsonLdGraph(
      JSON.stringify({
        "@context": "https://schema.org",
        "@graph": [
          {
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 2, name: "Inicio", item: "https://x.co" },
            ],
          },
        ],
      }),
    );
    expect(() => validateBreadcrumbPositions(graph)).toThrow(/position/);
  });

  it("la FAQ usa Question/acceptedAnswer y se omite si no hay preguntas", () => {
    const graph = parseJsonLdGraph(buildCalculatorGraph());
    const [faq] = jsonLdNodesByType(graph, "FAQPage");
    const questions = faq?.mainEntity as Array<Record<string, unknown>>;
    expect(questions[0]?.["@type"]).toBe("Question");
    expect(questions[0]?.acceptedAnswer).toMatchObject({ "@type": "Answer" });

    // Sin preguntas no se publica un FAQPage vacío (nada de datos ficticios).
    expect(faqPageNode([])).toBeNull();
  });

  it("la WebPage de la calculadora no inventa valoraciones ni reseñas", () => {
    const graph = parseJsonLdGraph(buildCalculatorGraph());
    const [webPage] = jsonLdNodesByType(graph, "WebPage");

    expect(webPage?.url).toBe(
      "https://calculaco.co/calculadoras/tributaria/iva",
    );
    expect(webPage?.dateModified).toBe("2026-12-03");
    expect(webPage).not.toHaveProperty("aggregateRating");
    expect(webPage).not.toHaveProperty("review");
  });

  it("el sitio publica WebSite y Organization coherentes y sin Inventar dominios", () => {
    const graph = parseJsonLdGraph(
      jsonLdGraph([websiteNode(), organizationNode()]),
    );
    const [website] = jsonLdNodesByType(graph, "WebSite");
    const [organization] = jsonLdNodesByType(graph, "Organization");

    expect(website?.url).toMatch(/^https?:\/\//);
    expect(organization?.url).toBe(website?.url);
    expect(organization?.logo).toMatch(/^https?:\/\/.+\/icon\.svg$/);
    expect(website?.inLanguage).toBe("es-CO");
    expect(website).not.toHaveProperty("aggregateRating");
  });
});
