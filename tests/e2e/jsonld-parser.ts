/**
 * Parser mínimo y sin dependencias de los bloques JSON-LD que publica el sitio.
 *
 * Se usa en dos lugares:
 *  - los specs e2e leen el HTML servido y validan los datos estructurados,
 *  - las pruebas unitarias (`tests/unit/qa/jsonld-parser.test.ts`) prueban el
 *    parser y la forma del `@graph` que genera `features/calculators/jsonld.ts`.
 *
 * No depende de Playwright ni de Next: es verificable en Node puro.
 */

export type JsonLdNode = Record<string, unknown>;

export type JsonLdGraph = {
  /** Siempre `https://schema.org`. */
  context: string;
  nodes: JsonLdNode[];
};

export class JsonLdParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "JsonLdParseError";
  }
}

const SCRIPT_PATTERN =
  /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;

/** Extrae el contenido crudo de cada `<script type="application/ld+json">`. */
export function extractJsonLdScripts(html: string): string[] {
  const blocks: string[] = [];
  for (const match of html.matchAll(SCRIPT_PATTERN)) {
    const content = match[1]?.trim();
    if (content) blocks.push(content);
  }
  return blocks;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Valida y normaliza un bloque JSON-LD.
 *
 * Acepta el formato `@graph` que emite el sitio y también un nodo suelto (por
 * ejemplo `WebSite`), para que el parser sirva aunque una ruta publique un solo
 * objeto.
 */
export function parseJsonLdGraph(raw: string): JsonLdGraph {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    throw new JsonLdParseError(
      `El bloque JSON-LD no es JSON válido: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }

  if (!isPlainObject(parsed)) {
    throw new JsonLdParseError(
      "El bloque JSON-LD debe ser un objeto JSON, no un arreglo ni un escalar.",
    );
  }

  const context = parsed["@context"];
  if (context !== "https://schema.org") {
    throw new JsonLdParseError(
      `@context inesperado: ${JSON.stringify(context)} (se esperaba "https://schema.org").`,
    );
  }

  const graph = parsed["@graph"];
  let nodes: JsonLdNode[];

  if (graph === undefined) {
    // Nodo suelto: se envuelve para que el llamador tenga una forma uniforme.
    nodes = [parsed];
  } else if (Array.isArray(graph)) {
    if (graph.length === 0) {
      throw new JsonLdParseError("El @graph está vacío.");
    }
    nodes = graph.map((node, index) => {
      if (!isPlainObject(node)) {
        throw new JsonLdParseError(
          `El nodo ${index} del @graph no es un objeto JSON.`,
        );
      }
      if ("@context" in node) {
        throw new JsonLdParseError(
          `El nodo ${index} del @graph repite @context; debe declararse una sola vez en la raíz.`,
        );
      }
      return node;
    });
  } else {
    throw new JsonLdParseError(
      `@graph debe ser un arreglo de nodos; se recibió ${typeof graph}.`,
    );
  }

  for (const [index, node] of nodes.entries()) {
    const type = node["@type"];
    if (typeof type !== "string" || type.trim() === "") {
      throw new JsonLdParseError(
        `El nodo ${index} del @graph no declara un @type válido.`,
      );
    }
  }

  return { context, nodes };
}

/** Tipos (`@type`) presentes, en orden y sin duplicados. */
export function jsonLdNodeTypes(graph: JsonLdGraph): string[] {
  const seen = new Set<string>();
  for (const node of graph.nodes) {
    const type = node["@type"];
    if (typeof type === "string") seen.add(type);
  }
  return [...seen];
}

/** Nodos de un `@type` concreto. */
export function jsonLdNodesByType(graph: JsonLdGraph, type: string): JsonLdNode[] {
  return graph.nodes.filter((node) => node["@type"] === type);
}

/**
 * Comprueba que todo `ListItem` de un `BreadcrumbList` tenga `position`
 * consecutiva desde 1 y un `name` no vacío con `item` navegable.
 */
export function validateBreadcrumbPositions(graph: JsonLdGraph): void {
  const breadcrumbs = jsonLdNodesByType(graph, "BreadcrumbList");
  if (breadcrumbs.length === 0) {
    throw new JsonLdParseError("No hay ningún nodo BreadcrumbList en el @graph.");
  }

  for (const breadcrumb of breadcrumbs) {
    const items = breadcrumb.itemListElement;
    if (!Array.isArray(items) || items.length === 0) {
      throw new JsonLdParseError(
        "BreadcrumbList sin itemListElement.",
      );
    }
    items.forEach((item, index) => {
      if (!isPlainObject(item)) {
        throw new JsonLdParseError(`ListItem ${index} no es un objeto.`);
      }
      if (item.position !== index + 1) {
        throw new JsonLdParseError(
          `ListItem ${index} tiene position ${String(item.position)}; se esperaba ${index + 1}.`,
        );
      }
      if (typeof item.name !== "string" || item.name.trim() === "") {
        throw new JsonLdParseError(`ListItem ${index} no tiene nombre.`);
      }
      if (typeof item.item !== "string" || !/^https?:\/\//.test(item.item)) {
        throw new JsonLdParseError(
          `ListItem ${index} no tiene una URL absoluta en "item".`,
        );
      }
    });
  }
}
