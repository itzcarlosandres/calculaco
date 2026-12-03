import { formatCop, formatCopExact } from "@/lib/money";
import type { CivilDate } from "@/lib/dates";

/**
 * Formateadores `es-CO` con zona horaria de Colombia.
 *
 * Las fechas civiles (las que representan un día del calendario: cumpleaños,
 * vigencias, festivos) se formatean en UTC para evitar desplazamientos; los
 * instantes (timestamps) se muestran en America/Bogota.
 */

const numberFormatter = new Intl.NumberFormat("es-CO");
const numberFormatter2 = new Intl.NumberFormat("es-CO", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const percentFormatter = new Intl.NumberFormat("es-CO", {
  style: "percent",
  maximumFractionDigits: 2,
});
const percentValueFormatter = new Intl.NumberFormat("es-CO", {
  maximumFractionDigits: 4,
});

const civilDateFormatter = new Intl.DateTimeFormat("es-CO", {
  day: "2-digit",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

const civilShortFormatter = new Intl.DateTimeFormat("es-CO", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "UTC",
});

const instantFormatter = new Intl.DateTimeFormat("es-CO", {
  day: "2-digit",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "America/Bogota",
});

export function formatNumber(value: number, decimals = 0): string {
  if (!Number.isFinite(value)) return "—";
  if (decimals <= 0) return numberFormatter.format(value);
  return new Intl.NumberFormat("es-CO", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

export function formatNumber2(value: number): string {
  return Number.isFinite(value) ? numberFormatter2.format(value) : "—";
}

/** Formatea una fracción como porcentaje: 0.04 → "4 %". */
export function formatFractionPercent(fraction: number): string {
  return Number.isFinite(fraction) ? percentFormatter.format(fraction) : "—";
}

/** Formatea un valor ya expresado en porcentaje: 4 → "4 %". */
export function formatPercentValue(percent: number): string {
  if (!Number.isFinite(percent)) return "—";
  return `${percentValueFormatter.format(percent)} %`;
}

/** Formatea moneda COP (sin decimales por defecto). */
export function formatCurrency(value: number): string {
  return formatCop(value);
}

/** Formatea moneda COP con decimales. */
export function formatCurrencyExact(value: number, decimals = 2): string {
  return formatCopExact(value, decimals);
}

/** "3 de diciembre de 2026" para fechas civiles. */
export function formatCivilDate(date: CivilDate | string): string {
  return civilDateFormatter.format(civilDateToUTC(date));
}

/** "03/12/2026" para fechas civiles. */
export function formatCivilDateShort(date: CivilDate | string): string {
  return civilShortFormatter.format(civilDateToUTC(date));
}

/** Formatea un instante en hora de Bogotá. */
export function formatInstant(value: Date | string): string {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "—";
  return instantFormatter.format(date);
}

function civilDateToUTC(date: CivilDate | string): Date {
  if (typeof date === "string") {
    const [year, month, day] = date.split("-").map(Number);
    return new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1));
  }
  return new Date(Date.UTC(date.year, date.month - 1, date.day));
}

/** Convierte una fecha a `YYYY-MM-DD`. */
export function toISODateInput(date: CivilDate | string): string {
  if (typeof date === "string") return date.slice(0, 10);
  return `${String(date.year).padStart(4, "0")}-${String(date.month).padStart(2, "0")}-${String(date.day).padStart(2, "0")}`;
}
