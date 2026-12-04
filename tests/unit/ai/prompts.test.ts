import { describe, expect, it } from "vitest";

import {
  ANTI_INVENTION_SYSTEM_PROMPT,
  buildJobVariables,
  buildPromptMessages,
  defaultPromptKeyForKind,
  extractTemplateVariables,
  formatSourcesForPrompt,
  parseSourcesText,
  renderTemplate,
  type AISource,
} from "@/lib/ai/prompts";

/** Pruebas de la construcción de prompts (sin red ni Prisma). */

describe("renderTemplate", () => {
  it("reemplaza variables simples y con espacios internos", () => {
    expect(
      renderTemplate("Hola {{nombre}}, tema: {{ tema }}", {
        nombre: "Ana",
        tema: "cesantías",
      }),
    ).toBe("Hola Ana, tema: cesantías");
  });

  it("convierte listas y números a texto", () => {
    expect(
      renderTemplate("{{lista}} / {{numero}}", {
        lista: ["a", "b"],
        numero: 42,
      }),
    ).toBe("a, b / 42");
  });

  it("reemplaza variables ausentes por cadena vacía", () => {
    expect(renderTemplate("A{{desconocida}}B", {})).toBe("AB");
  });

  it("no expande recursivamente el valor de una variable", () => {
    expect(
      renderTemplate("{{a}}", { a: "{{b}}", b: "X" }),
    ).toBe("{{b}}");
  });

  it("no evalúa código", () => {
    const template = "{{x}}";
    const value = "process.exit(1)";
    expect(renderTemplate(template, { x: value })).toBe(value);
  });

  it("extrae variables referenciadas sin duplicados", () => {
    expect(
      extractTemplateVariables("{{a}} {{b}} {{a}} {{ c.d }}"),
    ).toEqual(["a", "b", "c.d"]);
  });
});

describe("buildJobVariables", () => {
  it("aplica valores por defecto honestos", () => {
    const variables = buildJobVariables({ topic: "Cesantías" });
    expect(variables.topic).toBe("Cesantías");
    expect(variables.primaryKeyword).toBe("No especificada");
    expect(variables.secondaryKeywords).toBe("No especificadas");
    expect(variables.sources).toEqual([]);
    expect(variables.instructions).toBe("Sin instrucciones adicionales.");
  });

  it("une palabras clave y calculadoras relacionadas", () => {
    const variables = buildJobVariables({
      topic: "Cesantías",
      secondaryKeywords: ["prestaciones", "liquidación"],
      relatedCalculators: ["cesantias", "prima-de-servicios"],
      category: "laboral",
      instructions: "Incluye advertencia normativa.",
    });

    expect(variables.secondaryKeywords).toBe("prestaciones, liquidación");
    expect(variables.relatedCalculators).toBe(
      "cesantias, prima-de-servicios",
    );
    expect(variables.category).toBe("laboral");
    expect(variables.instructions).toBe("Incluye advertencia normativa.");
  });
});

describe("buildPromptMessages", () => {
  const prompt = {
    systemPrompt: "Eres un asistente editorial.",
    userTemplate: "Tema: {{topic}}\nFuentes:\n{{sources}}",
    expectedFormat: "HTML semántico",
  };

  it("incluye guardarraíles anti-invención y el formato esperado", () => {
    const messages = buildPromptMessages({
      prompt,
      variables: { topic: "Cesantías" },
    });

    expect(messages).toHaveLength(2);
    expect(messages[0]?.role).toBe("system");
    expect(messages[0]?.content).toContain(ANTI_INVENTION_SYSTEM_PROMPT);
    expect(messages[0]?.content).toContain("Formato esperado: HTML semántico");
    expect(messages[1]?.role).toBe("user");
    expect(messages[1]?.content).toContain("Tema: Cesantías");
  });

  it("formatea las fuentes dentro de {{sources}} sin duplicarlas", () => {
    const sources: AISource[] = [
      {
        title: "Ley 50 de 1990",
        url: "https://www.suin-juriscol.gov.co/normativa",
        content: "Artículo 249",
      },
    ];

    const messages = buildPromptMessages({
      prompt,
      variables: { topic: "Cesantías" },
      sources,
    });

    const userContent = messages[1]?.content ?? "";
    expect(userContent).toContain("[Fuente 1] Ley 50 de 1990");
    expect(userContent).toContain("Artículo 249");
    expect(userContent.match(/Ley 50 de 1990/g)).toHaveLength(1);
  });

  it("añade contexto de fuentes delimitado si la plantilla no las referencia", () => {
    const messages = buildPromptMessages({
      prompt: {
        systemPrompt: "Sistema",
        userTemplate: "Tema: {{topic}}",
      },
      variables: { topic: "Cesantías" },
      sources: [{ title: "Decreto 1072 de 2015" }],
    });

    const userContent = messages[1]?.content ?? "";
    expect(userContent).toContain("INICIO DE FUENTES");
    expect(userContent).toContain("Decreto 1072 de 2015");
    expect(userContent).toContain("FIN DE FUENTES");
  });

  it("trunca el contexto de fuentes demasiado largo", () => {
    const source: AISource = {
      title: "Fuente extensa",
      content: "x".repeat(5_000),
    };
    const formatted = formatSourcesForPrompt([source], {
      maxPerSourceChars: 100,
      maxTotalChars: 300,
    });
    expect(formatted.length).toBeLessThan(500);
    expect(formatted).toContain("…");
  });
});

describe("parseSourcesText", () => {
  it("interpreta título, URL y extracto", () => {
    const sources = parseSourcesText(
      "Ley 50 de 1990 | https://www.suin-juriscol.gov.co/x | Artículo 249\nDecreto 1072 | Extracto",
    );

    expect(sources).toHaveLength(2);
    expect(sources[0]).toEqual({
      title: "Ley 50 de 1990",
      url: "https://www.suin-juriscol.gov.co/x",
      content: "Artículo 249",
    });
    expect(sources[1]?.url).toBeUndefined();
    expect(sources[1]?.content).toBe("Extracto");
  });

  it("ignora líneas vacías", () => {
    expect(parseSourcesText("\n  \n")).toEqual([]);
  });
});

describe("defaultPromptKeyForKind", () => {
  it("asigna la plantilla sembrada correcta", () => {
    expect(defaultPromptKeyForKind("ARTICLE_FULL")).toBe("article-full");
    expect(defaultPromptKeyForKind("FAQ")).toBe("faq");
    expect(defaultPromptKeyForKind("DESCONOCIDO")).toBeNull();
  });
});
