import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import {
  articleNode,
  breadcrumbListNode,
  collectionPageNode,
  faqPageNode,
  jsonLdGraph,
  organizationNode,
  serializeJsonLd,
  websiteNode,
} from "@/lib/seo/jsonld";
import { JsonLd } from "@/lib/seo/jsonld-script";
import { siteConfig } from "@/lib/site";

describe("nodos JSON-LD", () => {
  it("describe Organization sin valoraciones ni reseñas inventadas", () => {
    const node = organizationNode();
    const serialized = JSON.stringify(node);

    expect(node["@type"]).toBe("Organization");
    expect(node.name).toBe(siteConfig.name);
    expect(serialized).not.toContain("aggregateRating");
    expect(serialized).not.toContain("review");
    expect(serialized).not.toContain("ratingValue");
  });

  it("describe WebSite con SearchAction hacia /buscar", () => {
    const node = websiteNode() as {
      "@type": string;
      potentialAction: {
        "@type": string;
        target: { urlTemplate: string };
        "query-input": string;
      };
    };

    expect(node["@type"]).toBe("WebSite");
    expect(node.potentialAction["@type"]).toBe("SearchAction");
    expect(node.potentialAction.target.urlTemplate).toBe(
      `${siteConfig.url}/buscar?q={search_term_string}`,
    );
    expect(node.potentialAction["query-input"]).toBe(
      "required name=search_term_string",
    );
  });

  it("numera posicionalmente las migas de pan", () => {
    const node = breadcrumbListNode([
      { name: "Inicio", url: `${siteConfig.url}/` },
      { name: "Calculadoras", url: `${siteConfig.url}/calculadoras` },
    ]) as unknown as { itemListElement: Array<{ position: number; name: string }> };

    expect(node.itemListElement).toHaveLength(2);
    expect(node.itemListElement.map((item) => item.position)).toEqual([1, 2]);
    expect(node.itemListElement[1]?.name).toBe("Calculadoras");
    expect(breadcrumbListNode([])).toBeNull();
  });

  it("emite Article solo con fechas y autor reales", () => {
    const node = articleNode({
      name: "Cómo leer una liquidación",
      description: "Guía práctica.",
      path: "/blog/como-leer-una-liquidacion",
      publishedTime: "2026-01-10T12:00:00.000Z",
      authorName: "Equipo editorial",
    }) as Record<string, unknown>;

    expect(node["@type"]).toBe("Article");
    expect(node.datePublished).toBe("2026-01-10T12:00:00.000Z");
    expect(node).not.toHaveProperty("dateModified");
    expect(node.author).toEqual({
      "@type": "Person",
      name: "Equipo editorial",
    });

    const withoutAuthor = articleNode({
      name: "Sin autor",
      path: "/blog/sin-autor",
    });
    expect(withoutAuthor).not.toHaveProperty("author");
    expect(JSON.stringify(withoutAuthor)).not.toContain("aggregateRating");
  });

  it("describe CollectionPage con un ItemList acotado", () => {
    const node = collectionPageNode({
      name: "Calculadoras laborales",
      path: "/calculadoras/laboral",
      items: [
        { name: "Prima", url: `${siteConfig.url}/calculadoras/laboral/prima` },
        { name: "Cesantías", url: `${siteConfig.url}/calculadoras/laboral/cesantias` },
      ],
    }) as {
      "@type": string;
      mainEntity: { "@type": string; numberOfItems: number };
    };

    expect(node["@type"]).toBe("CollectionPage");
    expect(node.mainEntity["@type"]).toBe("ItemList");
    expect(node.mainEntity.numberOfItems).toBe(2);
  });

  it("omite FAQPage cuando no hay preguntas válidas", () => {
    expect(faqPageNode([])).toBeNull();
    expect(faqPageNode([{ question: " ", answer: "x" }])).toBeNull();

    const node = faqPageNode([{ question: "¿Qué es?", answer: "Una respuesta." }]);
    expect(node).toMatchObject({
      "@type": "FAQPage",
      mainEntity: [
        {
          "@type": "Question",
          name: "¿Qué es?",
          acceptedAnswer: { "@type": "Answer", text: "Una respuesta." },
        },
      ],
    });
  });

  it("agrupa nodos en un único @graph sin repetir @context", () => {
    const graph = jsonLdGraph([
      { "@type": "WebSite", "@context": "https://schema.org" },
      null,
      { "@type": "Organization" },
    ]);

    expect(graph["@context"]).toBe("https://schema.org");
    expect(graph["@graph"]).toHaveLength(2);
    expect(
      (graph["@graph"] as Array<Record<string, unknown>>).every(
        (node) => !("@context" in node),
      ),
    ).toBe(true);
  });
});

describe("serialización segura", () => {
  it("escapa <, > y & para no cerrar la etiqueta script", () => {
    const serialized = serializeJsonLd({
      "@type": "Thing",
      name: "</script><script>alert(1)</script>",
    });

    expect(serialized).not.toContain("</script>");
    expect(serialized).not.toContain("<script>");
    expect(serialized).toContain("\\u003c");
  });

  it("renderiza un <script type=application/ld+json> con JSON escapado", () => {
    const html = renderToStaticMarkup(
      createElement(JsonLd, {
        data: { "@type": "Organization", name: "CalculaCO" },
      }),
    );

    expect(html).toContain('type="application/ld+json"');
    expect(html).toContain("CalculaCO");
    expect(html.match(/<script/g)).toHaveLength(1);
  });

  it("envuelve arreglos en @graph", () => {
    const html = renderToStaticMarkup(
      createElement(JsonLd, {
        data: [websiteNode(), organizationNode()],
      }),
    );

    expect(html).toContain('"@graph"');
    expect(html).toContain("WebSite");
    expect(html).toContain("Organization");
  });
});
