import { z } from "zod";

import { dayOfWeek, daysInMonth, isoToCivil, type CivilDate } from "@/lib/dates";
import { formatCivilDate } from "@/lib/format";

/**
 * Utilidades compartidas por las herramientas generales (fechas, unidades y
 * reglas de tres). Solo contienen operaciones de calendario civil y formato:
 * ningún cálculo depende de la zona horaria del equipo que ejecuta el motor.
 */

export const WEEKDAY_NAMES = [
  "domingo",
  "lunes",
  "martes",
  "miércoles",
  "jueves",
  "viernes",
  "sábado",
] as const;

/** Rango de años admitido: evita años de dos dígitos y fechas fuera de rango. */
export const MIN_YEAR = 1900;
export const MAX_YEAR = 2199;

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** `true` si el texto es `AAAA-MM-DD` y la fecha existe en el calendario. */
export function isRealCivilDate(iso: string): boolean {
  if (!ISO_DATE_PATTERN.test(iso)) return false;
  const { year, month, day } = isoToCivil(iso);
  if (year < MIN_YEAR || year > MAX_YEAR) return false;
  if (month < 1 || month > 12) return false;
  if (day < 1 || day > daysInMonth(year, month)) return false;
  return true;
}

/**
 * Fecha civil en formato `AAAA-MM-DD`. A diferencia de `z.coerce.date()`, no
 * convierte a instantes ni aplica zona horaria: valida que el día exista.
 */
export const civilDateSchema = z
  .string()
  .trim()
  .regex(
    ISO_DATE_PATTERN,
    "Usa el formato AAAA-MM-DD (por ejemplo, 2026-12-03).",
  )
  .refine(isRealCivilDate, "La fecha no existe en el calendario.");

/** Igual que `civilDateSchema`, pero admite el campo vacío del formulario. */
export const optionalCivilDateSchema = z
  .string()
  .trim()
  .optional()
  .refine(
    (value) => value === undefined || value === "" || isRealCivilDate(value),
    "La fecha no existe en el calendario o no usa el formato AAAA-MM-DD.",
  );

export function weekdayName(date: CivilDate): string {
  return WEEKDAY_NAMES[dayOfWeek(date)];
}

/** "3 de diciembre de 2026" (zona UTC, sin desplazamiento). */
export function longDate(date: CivilDate | string): string {
  return formatCivilDate(date);
}

/** Fecha civil a partir de `AAAA-MM-DD` (el esquema ya la validó). */
export function toCivilDate(iso: string): CivilDate {
  return isoToCivil(iso);
}

/** Redondea sin introducir decimales de punto flotante visibles. */
export function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

/** Deja ~12 cifras significativas para evitar artefactos binarios al convertir. */
export function roundSignificant(value: number): number {
  if (!Number.isFinite(value) || value === 0) return value;
  return Number(value.toPrecision(12));
}
