import { formatCivilDateShort } from "@/lib/format";

import type { CalcContext } from "../types";

/**
 * Utilidades internas de las calculadoras tributarias.
 *
 * Los motores tributarios no codifican tarifas ni valores: los leen del
 * snapshot de parámetros legales. Estas funciones resuelven el parámetro y
 * conservan su trazabilidad (periodo, vigencia, fuente y referencia normativa)
 * para que el resultado pueda auditarse.
 */

export type ResolvedLegalParam = {
  key: string;
  value: number;
  periodLabel: string;
  validFrom: string | null;
  validTo: string | null;
  sourceName: string | null;
  sourceUrl: string | null;
  normativeRef: string | null;
};

/**
 * Lee un parámetro legal. Devuelve `null` cuando no está verificado (`ok`) o
 * cuando no existe versión vigente, para que el motor bloquee el cálculo.
 */
export function readLegalParam(
  context: CalcContext,
  key: string,
): ResolvedLegalParam | null {
  const resolved = context.get(key);
  if (resolved.status !== "ok" || resolved.value === null) return null;

  const entry = context.snapshot.values[key];

  return {
    key,
    value: resolved.value,
    periodLabel: context.periodLabel,
    validFrom: resolved.validFrom,
    validTo: entry?.validTo ?? null,
    sourceName: entry?.sourceName ?? null,
    sourceUrl: resolved.sourceUrl,
    normativeRef: entry?.normativeRef ?? null,
  };
}

/**
 * Mensaje de bloqueo según el estado del parámetro. No se estima ningún valor:
 * si no está verificado, el motor se detiene.
 */
export function paramBlockedMessage(
  context: CalcContext,
  key: string,
  subject: string,
): string {
  const status = context.get(key).status;

  if (status === "pending_review") {
    return `${subject} está pendiente de verificación oficial para el periodo ${context.periodLabel}.`;
  }

  const lowerSubject = `${subject.charAt(0).toLowerCase()}${subject.slice(1)}`;
  return `No se encontró ${lowerSubject} para el periodo ${context.periodLabel}.`;
}

/** Notas de trazabilidad del parámetro legal usado en el cálculo. */
export function paramTraceNotes(
  context: CalcContext,
  param: ResolvedLegalParam,
  label: string,
  renderedValue: string,
): string[] {
  const notes: string[] = [
    `Fecha de referencia del cálculo: ${formatCivilDateShort(context.date)}.`,
    `${label}: ${renderedValue} (periodo ${param.periodLabel}).`,
  ];

  if (param.validFrom) {
    notes.push(
      param.validTo
        ? `Vigencia del parámetro: desde ${param.validFrom} hasta ${param.validTo}.`
        : `Vigencia del parámetro: desde ${param.validFrom}.`,
    );
  }

  if (param.sourceName && param.sourceUrl) {
    notes.push(`Fuente: ${param.sourceName} — ${param.sourceUrl}.`);
  } else if (param.sourceName) {
    notes.push(`Fuente: ${param.sourceName}.`);
  } else if (param.sourceUrl) {
    notes.push(`Fuente: ${param.sourceUrl}.`);
  }

  if (param.normativeRef) {
    notes.push(`Referencia normativa: ${param.normativeRef}.`);
  }

  return notes;
}

/** Valida que el parámetro sea un monto positivo antes de dividir entre él. */
export function isPositiveParam(value: number): boolean {
  return Number.isFinite(value) && value > 0;
}
