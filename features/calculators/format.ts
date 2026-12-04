import { formatNumber, formatNumber2, formatCivilDate } from "@/lib/format";
import { roundPeso } from "@/lib/money";

import type { BreakdownRow, CalcResult, Metric, MetricFormat } from "@/calculators/types";

/**
 * Presentación de resultados de calculadoras.
 *
 * Los motores devuelven números; aquí se convierten a texto con formato
 * colombiano (COP con separador de miles, porcentajes con coma decimal).
 */

export function formatByType(value: number | string, format?: MetricFormat): string {
  if (typeof value === "string") return value;
  if (!Number.isFinite(value)) return "—";

  switch (format) {
    case "currency":
      return new Intl.NumberFormat("es-CO", {
        style: "currency",
        currency: "COP",
        maximumFractionDigits: 0,
      }).format(roundPeso(value));
    case "percent":
      return `${formatNumber2(value)} %`;
    case "days":
      return `${formatNumber2(value)} días`;
    case "number":
      return formatNumber2(value);
    default:
      return formatNumber2(value);
  }
}

export function formatMetric(metric: Metric): string {
  return formatByType(metric.value, metric.format);
}

export function formatBreakdownValue(row: BreakdownRow): string {
  if (row.value === undefined) return "";
  return formatByType(row.value, row.format ?? "number");
}

/** Texto plano del resultado para copiar, imprimir o compartir. */
export function resultToPlainText(
  calculatorName: string,
  result: CalcResult,
): string {
  const lines: string[] = [calculatorName, "".padEnd(calculatorName.length, "-"), ""];

  if (result.blocked) {
    lines.push("RESULTADO NO DISPONIBLE");
    lines.push(result.blocked.reason);
    if (result.blocked.missingParams.length > 0) {
      lines.push(`Parámetros requeridos: ${result.blocked.missingParams.join(", ")}`);
    }
    return lines.join("\n");
  }

  for (const metric of result.headline) {
    lines.push(`${metric.label}: ${formatMetric(metric)}`);
  }

  if (result.breakdown.length > 0) {
    lines.push("");
    lines.push("Desglose:");
    for (const row of result.breakdown) {
      const value = formatBreakdownValue(row);
      lines.push(`${row.indent ? "  " : ""}${row.label}${value ? `: ${value}` : ""}`);
      if (row.note) lines.push(`    ${row.note}`);
    }
  }

  if (result.notes.length > 0) {
    lines.push("");
    for (const note of result.notes) lines.push(`Nota: ${note}`);
  }

  lines.push("");
  lines.push("Resultado orientativo generado en CalculaCO. No sustituye asesoría profesional.");
  return lines.join("\n");
}

/** Datos serializables del encabezado para la vista de resultado. */
export function headlineForDisplay(result: CalcResult): Array<{
  label: string;
  value: string;
  hint?: string;
  emphasis: string;
}> {
  return result.headline.map((metric) => ({
    label: metric.label,
    value: formatMetric(metric),
    hint: metric.hint,
    emphasis: metric.emphasis ?? "neutral",
  }));
}

/** Filas del desglose listas para renderizar. */
export function breakdownForDisplay(result: CalcResult): Array<{
  label: string;
  value: string;
  note?: string;
  indent: boolean;
  total: boolean;
}> {
  return result.breakdown.map((row) => ({
    label: row.label,
    value: formatBreakdownValue(row),
    note: row.note,
    indent: row.indent ?? false,
    total: row.total ?? false,
  }));
}

/** Fecha legible de última revisión. */
export function reviewedDateLabel(iso: string): string {
  return formatCivilDate(iso);
}
