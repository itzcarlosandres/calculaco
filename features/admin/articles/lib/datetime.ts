/**
 * Conversión de fechas para la programación de publicaciones.
 *
 * Colombia es UTC−5 sin horario de verano, así que un `<input type="datetime-local">`
 * (`2026-12-24T08:30`) representa la hora civil de Bogotá. Se convierte a UTC
 * restando el desplazamiento fijo; nunca se usa la zona del navegador ni del
 * servidor, que pueden ser distintas.
 */

export const BOGOTA_UTC_OFFSET_MINUTES = -300;

const DATETIME_LOCAL_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

/** `true` si el texto tiene la forma exacta `YYYY-MM-DDTHH:mm`. */
export function isDatetimeLocalValue(value: string): boolean {
  if (!DATETIME_LOCAL_PATTERN.test(value)) return false;
  const [datePart, timePart] = value.split("T");
  const [year, month, day] = (datePart ?? "").split("-").map(Number);
  const [hour, minute] = (timePart ?? "").split(":").map(Number);
  if ([year, month, day, hour, minute].some((part) => !Number.isFinite(part))) {
    return false;
  }
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  if (hour > 23 || minute > 59) return false;
  const probe = new Date(Date.UTC(year, month - 1, day, hour, minute));
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day
  );
}

/**
 * Instante UTC a partir de una hora civil de Bogotá (`2026-12-24T08:30` →
 * `2026-12-24T13:30:00.000Z`). Devuelve `null` si el formato no es válido.
 */
export function bogotaLocalToUtc(value: string): Date | null {
  const trimmed = value.trim();
  if (!isDatetimeLocalValue(trimmed)) return null;
  const withSeconds = `${trimmed}:00`;
  const offset =
    BOGOTA_UTC_OFFSET_MINUTES < 0
      ? `-${String(Math.abs(BOGOTA_UTC_OFFSET_MINUTES) / 60).padStart(2, "0")}:00`
      : `+${String(BOGOTA_UTC_OFFSET_MINUTES / 60).padStart(2, "0")}:00`;
  const parsed = new Date(`${withSeconds}${offset}`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Instante UTC a valor de `datetime-local` en hora de Bogotá.
 * `null` se representa como cadena vacía.
 */
export function utcToBogotaLocal(date: Date | null | undefined): string {
  if (!date) return "";
  const shifted = new Date(date.getTime() + BOGOTA_UTC_OFFSET_MINUTES * 60 * 1000);
  const year = shifted.getUTCFullYear();
  const month = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const day = String(shifted.getUTCDate()).padStart(2, "0");
  const hour = String(shifted.getUTCHours()).padStart(2, "0");
  const minute = String(shifted.getUTCMinutes()).padStart(2, "0");
  return `${year}-${month}-${day}T${hour}:${minute}`;
}

/** `true` si un artículo programado ya debe publicarse. */
export function isScheduleDue(
  scheduledAt: Date | null | undefined,
  now: Date = new Date(),
): boolean {
  if (!scheduledAt) return false;
  return scheduledAt.getTime() <= now.getTime();
}

/** Texto de ayuda del campo de programación. */
export const SCHEDULE_HELP =
  "Hora de Colombia (UTC−5). El artículo se publica automáticamente cuando la fecha se cumple.";
