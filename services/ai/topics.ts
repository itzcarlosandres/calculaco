/**
 * Generación masiva: interpreta una lista de temas en texto o CSV.
 *
 * Formatos admitidos:
 * - Texto: un tema por línea. Se aceptan viñetas (`- tema`, `1. tema`),
 *   comentarios con `#` y, opcionalmente, `Tema | palabra clave | categoría`.
 * - CSV: con cabecera (coma o punto y coma). Columnas reconocidas: tema/topic,
 *   palabra clave/keyword, categoría, intención, tono, público e instrucciones.
 *
 * Reglas: nada de HTML en los temas, longitud acotada, sin duplicados dentro del
 * lote y un máximo configurable de trabajos por envío.
 */

export const MAX_BULK_TOPICS = 50;
const MIN_TOPIC_CHARS = 3;
const MAX_TOPIC_CHARS = 300;
const MAX_EXTRA_FIELD_CHARS = 500;

export type ParsedBulkTopic = {
  /** Línea original (1-based) para reportar errores al operador. */
  line: number;
  topic: string;
  primaryKeyword: string | null;
  category: string | null;
  searchIntent: string | null;
  tone: string | null;
  audience: string | null;
  instructions: string | null;
};

export type BulkParseInvalid = {
  line: number;
  raw: string;
  reason: string;
};

export type BulkParseResult = {
  mode: "text" | "csv";
  topics: ParsedBulkTopic[];
  invalid: BulkParseInvalid[];
  duplicatesInInput: string[];
};

type CsvField =
  | "topic"
  | "primaryKeyword"
  | "category"
  | "searchIntent"
  | "tone"
  | "audience"
  | "instructions";

const HEADER_ALIASES: Record<CsvField, readonly string[]> = {
  topic: ["tema", "topics", "topic", "titulo", "titulo tentativo", "tema principal"],
  primaryKeyword: [
    "palabra clave",
    "palabra clave principal",
    "keyword",
    "primary keyword",
    "primarykeyword",
  ],
  category: ["categoria", "category", "categoría"],
  searchIntent: [
    "intencion",
    "intención",
    "intencion de busqueda",
    "search intent",
    "searchintent",
  ],
  tone: ["tono", "tone"],
  audience: ["publico", "público", "audiencia", "audience"],
  instructions: ["instrucciones", "instructions", "notas", "instruccion"],
};

function stripControlChars(value: string): string {
  return value
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeHeader(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeForDedupe(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function parseCsvLine(line: string, delimiter: string): string[] {
  const fields: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];

    if (inQuotes) {
      if (char === '"') {
        if (line[index + 1] === '"') {
          current += '"';
          index += 1;
        } else {
          inQuotes = false;
        }
      } else {
        current += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === delimiter) {
      fields.push(current);
      current = "";
    } else {
      current += char;
    }
  }

  fields.push(current);
  return fields.map((field) => stripControlChars(field));
}

function detectDelimiter(headerLine: string): "," | ";" | null {
  const comma = (headerLine.match(/,/g) ?? []).length;
  const semicolon = (headerLine.match(/;/g) ?? []).length;
  if (comma === 0 && semicolon === 0) return null;
  return semicolon > comma ? ";" : ",";
}

function mapHeader(fields: readonly string[]): Partial<Record<CsvField, number>> | null {
  const result: Partial<Record<CsvField, number>> = {};

  fields.forEach((field, index) => {
    const normalized = normalizeHeader(field);
    for (const [key, aliases] of Object.entries(HEADER_ALIASES) as Array<
      [CsvField, readonly string[]]
    >) {
      if (result[key] !== undefined) continue;
      if (aliases.includes(normalized)) result[key] = index;
    }
  });

  return result.topic === undefined ? null : result;
}

function optionalField(
  value: string | undefined,
  maxChars = MAX_EXTRA_FIELD_CHARS,
): string | null {
  if (!value) return null;
  const clean = stripControlChars(value);
  return clean ? clean.slice(0, maxChars) : null;
}

function validateTopic(topic: string): string | null {
  if (topic.length < MIN_TOPIC_CHARS) {
    return `El tema debe tener al menos ${MIN_TOPIC_CHARS} caracteres.`;
  }
  if (topic.length > MAX_TOPIC_CHARS) {
    return `El tema supera ${MAX_TOPIC_CHARS} caracteres.`;
  }
  if (/<[^>]+>/.test(topic)) {
    return "El tema no debe contener HTML.";
  }
  return null;
}

type TopicDraft = Omit<ParsedBulkTopic, "line">;

function draftFromCsvRow(
  fields: readonly string[],
  header: Partial<Record<CsvField, number>>,
): TopicDraft {
  const read = (key: CsvField): string | undefined => {
    const index = header[key];
    return index === undefined ? undefined : fields[index];
  };

  return {
    topic: stripControlChars(read("topic") ?? "").slice(0, MAX_TOPIC_CHARS),
    primaryKeyword: optionalField(read("primaryKeyword"), 150),
    category: optionalField(read("category"), 120),
    searchIntent: optionalField(read("searchIntent"), 120),
    tone: optionalField(read("tone"), 120),
    audience: optionalField(read("audience"), 200),
    instructions: optionalField(read("instructions"), 2_000),
  };
}

/**
 * Interpreta el texto pegado por el operador. No lanza: reporta cada línea
 * inválida para que la UI muestre qué se omitió y por qué.
 */
export function parseBulkTopics(
  textOrCsv: string,
  options: { maxTopics?: number } = {},
): BulkParseResult {
  const maxTopics = Math.min(
    Math.max(1, Math.trunc(options.maxTopics ?? MAX_BULK_TOPICS)),
    MAX_BULK_TOPICS,
  );

  const result: BulkParseResult = {
    mode: "text",
    topics: [],
    invalid: [],
    duplicatesInInput: [],
  };

  const raw = (textOrCsv ?? "").replace(/^\uFEFF/, "");
  const lines = raw.split(/\r?\n/);

  // Localizar la primera línea con contenido para decidir si hay cabecera CSV.
  let headerIndex = -1;
  for (let index = 0; index < lines.length; index += 1) {
    const line = (lines[index] ?? "").trim();
    if (!line || line.startsWith("#")) continue;
    headerIndex = index;
    break;
  }

  if (headerIndex === -1) return result;

  const headerLine = lines[headerIndex] ?? "";
  const delimiter = detectDelimiter(headerLine);

  if (delimiter) {
    const headerFields = parseCsvLine(headerLine, delimiter);
    const header = mapHeader(headerFields);

    if (header) {
      result.mode = "csv";

      for (let index = headerIndex + 1; index < lines.length; index += 1) {
        const line = (lines[index] ?? "").trim();
        if (!line || line.startsWith("#")) continue;

        const lineNumber = index + 1;
        const fields = parseCsvLine(line, delimiter);
        const draft = draftFromCsvRow(fields, header);
        const problem = validateTopic(draft.topic);

        if (problem) {
          result.invalid.push({ line: lineNumber, raw: line.slice(0, 300), reason: problem });
          continue;
        }

        if (result.topics.length >= maxTopics) {
          result.invalid.push({
            line: lineNumber,
            raw: line.slice(0, 300),
            reason: `Límite de ${maxTopics} temas por lote superado.`,
          });
          continue;
        }

        const key = normalizeForDedupe(draft.topic);
        if (result.topics.some((topic) => normalizeForDedupe(topic.topic) === key)) {
          result.duplicatesInInput.push(draft.topic);
          continue;
        }

        result.topics.push({ line: lineNumber, ...draft });
      }

      return result;
    }
  }

  // Modo texto: una entrada por línea.
  const seen = new Set<string>();

  for (let index = 0; index < lines.length; index += 1) {
    const original = (lines[index] ?? "").trim();
    if (!original || original.startsWith("#")) continue;

    const lineNumber = index + 1;
    const withoutBullet = original.replace(/^(?:[-*•]|\d+[.)])\s+/, "").trim();
    if (!withoutBullet) continue;

    const parts = withoutBullet.split("|").map((part) => stripControlChars(part));
    const topic = (parts[0] ?? "").slice(0, MAX_TOPIC_CHARS);
    const problem = validateTopic(topic);

    if (problem) {
      result.invalid.push({
        line: lineNumber,
        raw: original.slice(0, 300),
        reason: problem,
      });
      continue;
    }

    if (result.topics.length >= maxTopics) {
      result.invalid.push({
        line: lineNumber,
        raw: original.slice(0, 300),
        reason: `Límite de ${maxTopics} temas por lote superado.`,
      });
      continue;
    }

    const key = normalizeForDedupe(topic);
    if (seen.has(key)) {
      result.duplicatesInInput.push(topic);
      continue;
    }
    seen.add(key);

    result.topics.push({
      line: lineNumber,
      topic,
      primaryKeyword: optionalField(parts[1], 150),
      category: optionalField(parts[2], 120),
      searchIntent: null,
      tone: null,
      audience: null,
      instructions: null,
    });
  }

  return result;
}
