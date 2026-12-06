import { readFileSync, writeFileSync } from "node:fs";

/**
 * Codemod: envuelve lecturas de repositorio en `buildSafeRead` para que
 * `next build` funcione sin PostgreSQL (imagen Docker / Dokploy).
 *
 * El parser respeta paréntesis, corchetes y genéricos `<...>` para no confundir
 * el `{` de un tipo (p. ej. `Promise<Array<{ slug: string }>>`) con el cuerpo.
 */

const FILES = {
  "repositories/calculators.repository.ts": {
    findPublishedCalculators: "[]",
    findFeaturedCalculators: "[]",
    findPublishedCalculatorBySlug: "null",
    findCalculatorsByCategorySlug: "[]",
    findCalculatorCategories: "[]",
    findPublishedCalculatorRoutes: "[]",
    findRelatedPublishedCalculators: "[]",
  },
  "repositories/legal-parameters.repository.ts": {
    findAllLegalParameters: "[]",
    findLegalParameterByKey: "null",
    findAvailableParameterYears: "[]",
    buildLegalParameterSnapshot:
      '{ asOf: asOf.slice(0, 10), periodLabel: asOf.slice(0, 4), values: {}, missingKeys: [] }',
  },
  "repositories/content.repository.ts": {
    countPublishedArticles: "0",
    findPublishedArticles: "[]",
    searchPublishedArticles: "[]",
    countPublishedArticlesMatching: "0",
    findPublishedArticleSlugs: "[]",
    findPublishedArticleBySlug: "null",
    findArticleTaxonomy: "[]",
    findRelatedPublishedArticles: "[]",
    findEditorialCategories: "[]",
    findPublishedPages: "[]",
    findPublishedPageBySlug: "null",
    findPublishedPageSlugs: "[]",
    findActiveIndicators: "[]",
    searchPublishedCalculators: "[]",
    countPublishedCalculatorsMatching: "0",
  },
};

function skipString(text, index) {
  const quote = text[index];
  let i = index + 1;
  while (i < text.length) {
    if (text[i] === "\\") {
      i += 2;
      continue;
    }
    if (text[i] === quote) return i + 1;
    i += 1;
  }
  return i;
}

/** Encuentra el cuerpo `{...}` de la función a partir del nombre. */
function findBody(text, startIndex) {
  let i = startIndex;

  // 1. Saltar el paréntesis de parámetros.
  let parens = 0;
  let foundParen = false;
  for (; i < text.length; i += 1) {
    const char = text[i];
    if (char === '"' || char === "'" || char === "`") {
      i = skipString(text, i) - 1;
      continue;
    }
    if (char === "(") {
      parens += 1;
      foundParen = true;
    } else if (char === ")") {
      parens -= 1;
      if (foundParen && parens === 0) {
        i += 1;
        break;
      }
    }
  }

  // 2. Saltar el tipo de retorno: los `{` dentro de `<...>` no son el cuerpo.
  let angles = 0;
  for (; i < text.length; i += 1) {
    const char = text[i];
    if (char === '"' || char === "'" || char === "`") {
      i = skipString(text, i) - 1;
      continue;
    }
    if (char === "<") angles += 1;
    else if (char === ">") angles = Math.max(0, angles - 1);
    else if (char === "{" && angles === 0) {
      // 3. Emparejar llaves del cuerpo.
      let depth = 0;
      for (let j = i; j < text.length; j += 1) {
        const inner = text[j];
        if (inner === '"' || inner === "'" || inner === "`") {
          j = skipString(text, j) - 1;
          continue;
        }
        if (inner === "{") depth += 1;
        else if (inner === "}") {
          depth -= 1;
          if (depth === 0) return { open: i, close: j };
        }
      }
      return null;
    } else if (char === ";") {
      return null; // Sobrecarga o declaración sin cuerpo.
    }
  }

  return null;
}

let patched = 0;

for (const [file, functions] of Object.entries(FILES)) {
  let content = readFileSync(file, "utf8");
  const importLine = 'import { buildSafeRead } from "@/lib/build-safe";';

  if (!content.includes(importLine)) {
    const firstImportEnd = content.indexOf("\n", content.indexOf("import "));
    content = `${content.slice(0, firstImportEnd + 1)}${importLine}\n${content.slice(firstImportEnd + 1)}`;
  }

  for (const [name, fallback] of Object.entries(functions)) {
    const marker = `export async function ${name}(`;
    const start = content.indexOf(marker);
    if (start === -1) {
      console.warn(`· ${file}: no se encontró ${name}`);
      continue;
    }
    if (content.slice(start, start + 500).includes("buildSafeRead(")) continue;

    const body = findBody(content, start + marker.length - 1);
    if (!body) {
      console.warn(`· ${file}: no se pudo delimitar ${name}`);
      continue;
    }

    const inner = content.slice(body.open + 1, body.close);
    const replacement = `{
  return buildSafeRead(
    "${name}",
    async () => {${inner}},
    ${fallback},
  );
}`;

    content = content.slice(0, body.open) + replacement + content.slice(body.close + 1);
    patched += 1;
  }

  writeFileSync(file, content, "utf8");
  console.log(`${file}: procesado`);
}

console.log(`Funciones envueltas: ${patched}`);
