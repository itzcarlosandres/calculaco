/**
 * Helpers de contenido editorial: FAQs, referencias y comparación de revisiones.
 *
 * Los campos `faqs` y `references` se guardan como JSON en la base; aquí se
 * normalizan y se validan para que el editor y la vista previa trabajen con datos
 * siempre bien formados (nunca se confía en el JSON almacenado).
 */

export type FaqEntry = { question: string; answer: string };
export type ReferenceEntry = { title: string; url: string; source: string };

export const MAX_FAQS = 20;
export const MAX_REFERENCES = 30;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function trimmedString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/** Normaliza el JSON de FAQs almacenado: descarta entradas incompletas. */
export function parseFaqsJson(value: unknown): FaqEntry[] {
  if (!Array.isArray(value)) return [];
  const result: FaqEntry[] = [];
  for (const item of value) {
    if (!isRecord(item)) continue;
    const question = trimmedString(item.question ?? item.pregunta);
    const answer = trimmedString(item.answer ?? item.respuesta);
    if (!question || !answer) continue;
    result.push({ question, answer });
    if (result.length >= MAX_FAQS) break;
  }
  return result;
}

/** Normaliza el JSON de referencias almacenado: conserva solo las completas. */
export function parseReferencesJson(value: unknown): ReferenceEntry[] {
  if (!Array.isArray(value)) return [];
  const result: ReferenceEntry[] = [];
  for (const item of value) {
    if (!isRecord(item)) continue;
    const title = trimmedString(item.title ?? item.titulo);
    const url = trimmedString(item.url);
    const source = trimmedString(item.source ?? item.fuente);
    if (!title) continue;
    result.push({ title, url, source });
    if (result.length >= MAX_REFERENCES) break;
  }
  return result;
}

/** Lista de cadenas a partir de un JSON desconocido (`[]` si no aplica). */
export function parseStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => (typeof item === "string" ? item.trim() : ""))
    .filter((item) => item.length > 0);
}

/** Serializa FAQs para persistir (`Prisma.Json`). */
export function serializeFaqs(faqs: readonly FaqEntry[]): FaqEntry[] {
  return faqs
    .map((faq) => ({
      question: faq.question.trim(),
      answer: faq.answer.trim(),
    }))
    .filter((faq) => faq.question !== "" && faq.answer !== "")
    .slice(0, MAX_FAQS);
}

/** Serializa referencias para persistir (`Prisma.Json`). */
export function serializeReferences(
  references: readonly ReferenceEntry[],
): ReferenceEntry[] {
  return references
    .map((reference) => ({
      title: reference.title.trim(),
      url: reference.url.trim(),
      source: reference.source.trim(),
    }))
    .filter((reference) => reference.title !== "")
    .slice(0, MAX_REFERENCES);
}

/**
 * Texto de FAQ en formato legible para lectores de pantalla y metadatos:
 * `"Pregunta: respuesta"`.
 */
export function faqToPlainText(faq: FaqEntry): string {
  return `${faq.question}: ${faq.answer}`;
}

/** Campos comparables de una revisión (lo que se muestra en el historial). */
export type RevisionSnapshot = {
  title: string;
  excerpt: string | null;
  contentHtml: string;
  status: string;
};

export type ChangedField = { field: string; label: string };

const REVISION_FIELDS: { field: keyof RevisionSnapshot; label: string }[] = [
  { field: "title", label: "Título" },
  { field: "excerpt", label: "Extracto" },
  { field: "contentHtml", label: "Contenido" },
  { field: "status", label: "Estado" },
];

/**
 * Comparación simple entre dos revisiones: devuelve los campos que cambiaron.
 * Es deliberadamente textual (no hay diff por líneas) para que el historial sea
 * legible y honesto: indica qué cambió, no cuánto.
 */
export function summarizeRevisionChanges(
  previous: RevisionSnapshot | null,
  next: RevisionSnapshot,
): ChangedField[] {
  if (!previous) return [];
  return REVISION_FIELDS.filter(
    (item) => (previous[item.field] ?? "") !== (next[item.field] ?? ""),
  ).map((item) => ({ field: item.field, label: item.label }));
}

/** Diferencia de longitud en caracteres del contenido (`+12` / `−30`). */
export function contentLengthDelta(previousHtml: string, nextHtml: string): number {
  const previous = previousHtml.trim().length;
  const next = nextHtml.trim().length;
  return next - previous;
}

/** Etiqueta legible del delta de longitud. */
export function formatLengthDelta(delta: number): string {
  if (delta === 0) return "sin cambios de longitud";
  const sign = delta > 0 ? "+" : "−";
  return `${sign}${Math.abs(delta)} caracteres`;
}
