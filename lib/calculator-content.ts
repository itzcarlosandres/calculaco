import type { AnyCalculatorDefinition } from "@/calculators/types";

/**
 * Renderiza el contenido editorial de una calculadora a HTML semántico.
 *
 * Se usa en el seed (Calculator.contentHtml) y como fallback de la página pública
 * cuando todavía no existe una versión editada desde el panel administrativo.
 * El HTML es generado por nosotros a partir de datos del código: no es contenido
 * de usuario, pero igualmente se sanitiza al renderizar.
 */

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatExampleInputs(inputs: Record<string, string | number>): string {
  return Object.entries(inputs)
    .map(([key, value]) => `${escapeHtml(key)} = ${escapeHtml(String(value))}`)
    .join(" · ");
}

export function renderCalculatorContentHtml(
  definition: AnyCalculatorDefinition,
): string {
  const parts: string[] = [];

  parts.push(`<h2>Qué calcula esta herramienta</h2>`);
  parts.push(`<p>${escapeHtml(definition.intro)}</p>`);

  if (definition.formulas.length > 0) {
    parts.push(`<h2>Fórmulas utilizadas</h2>`);
    parts.push(`<div class="formulas">`);
    for (const formula of definition.formulas) {
      parts.push(`<h3>${escapeHtml(formula.title)}</h3>`);
      parts.push(`<p><code>${escapeHtml(formula.expression)}</code></p>`);
      parts.push(`<p>${escapeHtml(formula.explanation)}</p>`);
    }
    parts.push(`</div>`);
  }

  if (definition.examples.length > 0) {
    parts.push(`<h2>Ejemplos prácticos</h2>`);
    for (const example of definition.examples) {
      parts.push(`<h3>${escapeHtml(example.title)}</h3>`);
      parts.push(`<p>${formatExampleInputs(example.inputs)}</p>`);
      parts.push(`<p><strong>Resultado:</strong> ${escapeHtml(example.result)}</p>`);
      if (example.explanation) {
        parts.push(`<p>${escapeHtml(example.explanation)}</p>`);
      }
    }
  }

  if (definition.faqs.length > 0) {
    parts.push(`<h2>Preguntas frecuentes</h2>`);
    for (const faq of definition.faqs) {
      parts.push(`<h3>${escapeHtml(faq.question)}</h3>`);
      parts.push(`<p>${escapeHtml(faq.answer)}</p>`);
    }
  }

  if (definition.sources.length > 0) {
    parts.push(`<h2>Fuentes y referencias</h2>`);
    parts.push(`<ul>`);
    for (const source of definition.sources) {
      const reference = source.normativeRef
        ? ` — <em>${escapeHtml(source.normativeRef)}</em>`
        : "";
      if (source.url) {
        parts.push(
          `<li><a href="${escapeHtml(source.url)}" rel="noopener noreferrer nofollow" target="_blank">${escapeHtml(source.label)}</a>${reference}</li>`,
        );
      } else {
        parts.push(`<li>${escapeHtml(source.label)}${reference}</li>`);
      }
    }
    parts.push(`</ul>`);
  }

  return parts.join("\n");
}

/** Resumen textual del resultado, para copiar o compartir. */
export function buildResultSummary(
  calculatorName: string,
  summary: string | undefined,
  headline: Array<{ label: string; value: number | string }>,
): string {
  if (summary) return `${calculatorName} — ${summary}`;
  const lines = headline.map((item) => `${item.label}: ${item.value}`);
  return `${calculatorName} — ${lines.join(" · ")}`;
}
