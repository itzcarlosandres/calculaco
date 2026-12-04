import { z } from "zod";

/**
 * Esquemas Zod compartidos por los formularios del panel.
 *
 * Se mantienen sin `.transform()` a propósito: los valores del formulario y de
 * la Server Action comparten el mismo tipo, lo que evita dobles conversiones y
 * mantiene la validación idéntica en cliente y servidor.
 */

/** Slug ASCII en minúsculas: `liquidacion-laboral`. */
export const slugSchema = z
  .string()
  .trim()
  .min(2, "El slug debe tener al menos 2 caracteres.")
  .max(120, "El slug no puede superar los 120 caracteres.")
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    "Usa solo minúsculas, números y guiones simples (sin espacios ni acentos).",
  );

/** Texto obligatorio con longitud acotada. */
export function requiredText(min: number, max: number, label: string) {
  return z
    .string()
    .trim()
    .min(min, `${label} es obligatorio (mínimo ${min} caracteres).`)
    .max(max, `${label} no puede superar los ${max} caracteres.`);
}

/** Texto opcional: el formulario envía "" cuando está vacío. */
export function optionalText(max: number, label: string) {
  return z
    .string()
    .trim()
    .max(max, `${label} no puede superar los ${max} caracteres.`);
}

/** URL HTTP(S) opcional. Cadena vacía = sin URL. */
export const optionalUrlSchema = z
  .string()
  .trim()
  .max(2048, "La URL no puede superar los 2048 caracteres.")
  .refine(
    (value) =>
      value === "" ||
      /^https?:\/\/[^\s]+$/i.test(value),
    "La URL debe iniciar con http:// o https:// y no contener espacios.",
  );

/** Fecha civil `YYYY-MM-DD` válida (sin conversión de zona horaria). */
export const civilDateSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "La fecha debe tener el formato AAAA-MM-DD.")
  .refine((value) => {
    const [year, month, day] = value.split("-").map(Number);
    if (!year || !month || !day) return false;
    const date = new Date(Date.UTC(year, month - 1, day));
    return (
      date.getUTCFullYear() === year &&
      date.getUTCMonth() === month - 1 &&
      date.getUTCDate() === day
    );
  }, "La fecha no existe en el calendario.");

/** Número decimal escrito con punto (formularios HTML number). */
export function decimalStringSchema(input: {
  label: string;
  min?: number;
  max?: number;
  allowEmpty?: boolean;
}) {
  const { label, min, max, allowEmpty = false } = input;
  return z
    .string()
    .trim()
    .refine(
      (value) => allowEmpty ? value === "" || Number.isFinite(Number(value)) : value !== "" && Number.isFinite(Number(value)),
      `${label} debe ser un número válido.`,
    )
    .refine((value) => {
      if (value === "") return true;
      const numeric = Number(value);
      if (min !== undefined && numeric < min) return false;
      if (max !== undefined && numeric > max) return false;
      return true;
    }, `${label} está fuera del rango permitido${min !== undefined ? ` (${min}` : ""}${max !== undefined ? `–${max})` : ")"}.`);
}

/** Entero positivo escrito como texto (orden, páginas, etc.). */
export function integerStringSchema(label: string, input: { min?: number; max?: number } = {}) {
  const { min = 0, max = 100_000 } = input;
  return z
    .string()
    .trim()
    .regex(/^\d+$/, `${label} debe ser un número entero.`)
    .refine((value) => {
      const numeric = Number(value);
      return numeric >= min && numeric <= max;
    }, `${label} debe estar entre ${min} y ${max}.`);
}

/** Convierte el texto de un formulario en número (o `null`). */
export function parseNumberText(value: string | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  const trimmed = value.trim();
  if (trimmed === "") return null;
  const numeric = Number(trimmed);
  return Number.isFinite(numeric) ? numeric : null;
}

/** Fecha civil ISO (`YYYY-MM-DD`) a medianoche UTC, como guarda la base. */
export function civilDateToDate(value: string): Date {
  return new Date(`${value.slice(0, 10)}T00:00:00.000Z`);
}

/** Comprueba si dos rangos de vigencia `[from, to)` se solapan. */
export function rangesOverlap(
  a: { from: Date; to: Date | null },
  b: { from: Date; to: Date | null },
): boolean {
  const aEnd = a.to ? a.to.getTime() : Number.POSITIVE_INFINITY;
  const bEnd = b.to ? b.to.getTime() : Number.POSITIVE_INFINITY;
  return a.from.getTime() < bEnd && b.from.getTime() < aEnd;
}

/** Lee un número de página desde `searchParams` (mínimo 1). */
export function parsePageParam(value: string | string[] | undefined): number {
  const raw = Array.isArray(value) ? value[0] : value;
  const numeric = Number(raw);
  return Number.isInteger(numeric) && numeric > 0 ? numeric : 1;
}

/** Lee un texto de filtro desde `searchParams`, recortado y acotado. */
export function parseFilterParam(
  value: string | string[] | undefined,
  maxLength = 120,
): string {
  const raw = Array.isArray(value) ? value[0] : value;
  return (raw ?? "").trim().slice(0, maxLength);
}
