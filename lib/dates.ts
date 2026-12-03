/**
 * Fechas civiles y calendario colombiano.
 *
 * Colombia usa UTC−5 todo el año (sin horario de verano), por lo que la
 * aritmética de fechas civiles se hace en UTC sin librerías de zona horaria.
 * Una "fecha civil" es un día del calendario (cumpleaños, vigencia, festivo) y
 * NO un instante: nunca se le aplica una conversión de zona.
 */

export type CivilDate = {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
};

export const MS_PER_DAY = 86_400_000;
export const COLOMBIA_UTC_OFFSET_HOURS = -5;
const SUNDAY = 0;
const MONDAY = 1;

export function isoToCivil(iso: string): CivilDate {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!match) throw new Error(`Fecha ISO inválida: ${iso}`);
  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
  };
}

export function civilToISO(date: CivilDate): string {
  const year = String(date.year).padStart(4, "0");
  const month = String(date.month).padStart(2, "0");
  const day = String(date.day).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function civilToUTCDate(date: CivilDate): Date {
  return new Date(Date.UTC(date.year, date.month - 1, date.day));
}

export function utcDateToCivil(date: Date): CivilDate {
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
  };
}

export function civilToEpochDay(date: CivilDate): number {
  return Math.floor(civilToUTCDate(date).getTime() / MS_PER_DAY);
}

export function epochDayToCivil(epochDay: number): CivilDate {
  return utcDateToCivil(new Date(epochDay * MS_PER_DAY));
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function addDays(date: CivilDate, days: number): CivilDate {
  return epochDayToCivil(civilToEpochDay(date) + Math.trunc(days));
}

export function addMonths(date: CivilDate, months: number): CivilDate {
  const totalMonths = date.year * 12 + (date.month - 1) + Math.trunc(months);
  const year = Math.floor(totalMonths / 12);
  const month = (totalMonths % 12) + 1;
  const day = Math.min(date.day, daysInMonth(year, month));
  return { year, month, day };
}

export function addYears(date: CivilDate, years: number): CivilDate {
  const year = date.year + Math.trunc(years);
  return { year, month: date.month, day: Math.min(date.day, daysInMonth(year, date.month)) };
}

/** 0 = domingo … 6 = sábado. */
export function dayOfWeek(date: CivilDate): number {
  return civilToUTCDate(date).getUTCDay();
}

export function isWeekend(date: CivilDate): boolean {
  const dow = dayOfWeek(date);
  return dow === SUNDAY || dow === 6;
}

export function compareCivil(a: CivilDate, b: CivilDate): number {
  return civilToEpochDay(a) - civilToEpochDay(b);
}

export function isSameCivil(a: CivilDate, b: CivilDate): boolean {
  return compareCivil(a, b) === 0;
}

/** Diferencia en días completos (`to - from`). */
export function diffDays(from: CivilDate, to: CivilDate): number {
  return civilToEpochDay(to) - civilToEpochDay(from);
}

/** Diferencia en meses y días (usada para edad y tiempo de servicio). */
export function diffMonthsAndDays(
  from: CivilDate,
  to: CivilDate,
): { months: number; days: number } {
  if (compareCivil(to, from) < 0) return { months: 0, days: 0 };

  let months =
    (to.year - from.year) * 12 + (to.month - from.month);
  if (to.day < from.day) months -= 1;
  if (months < 0) months = 0;

  const anchor = addMonths(from, months);
  const days = diffDays(anchor, to);
  return { months, days };
}

/** Años cumplidos entre dos fechas. */
export function ageInYears(birth: CivilDate, reference: CivilDate): number {
  const { months } = diffMonthsAndDays(birth, reference);
  return Math.floor(months / 12);
}

/** Fecha actual en Colombia (UTC−5), independiente del reloj local del servidor. */
export function todayBogota(now: Date = new Date()): CivilDate {
  const shifted = new Date(
    now.getTime() + COLOMBIA_UTC_OFFSET_HOURS * 60 * 60 * 1000,
  );
  return utcDateToCivil(shifted);
}

/** Instante actual como ISO de fecha civil en Colombia. */
export function todayBogotaISO(now: Date = new Date()): string {
  return civilToISO(todayBogota(now));
}

/** Lunes de la misma semana (o el mismo día si ya es lunes). */
export function nextMonday(date: CivilDate): CivilDate {
  const dow = dayOfWeek(date);
  if (dow === MONDAY) return date;
  const delta = (MONDAY - dow + 7) % 7;
  return addDays(date, delta);
}

/**
 * Domingo de Pascua (algoritmo gregoriano de Meeus/Jones/Butcher), base del
 * calendario litúrgico usado por la Ley 51 de 1983.
 */
export function easterSunday(year: number): CivilDate {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return { year, month, day };
}

/**
 * Festivos nacionales de Colombia para un año (Ley 51 de 1983 y Ley 2101).
 * Incluye los fijos, los trasladados al lunes (Ley Emiliani) y los derivados
 * de la Pascua.
 */
export function colombiaHolidays(year: number): CivilDate[] {
  const fixed: Array<[number, number]> = [
    [1, 1],
    [5, 1],
    [7, 20],
    [8, 7],
    [12, 8],
    [12, 25],
  ];

  const emiliani: Array<[number, number]> = [
    [1, 6], // Reyes Magos
    [3, 19], // San José
    [6, 29], // San Pedro y San Pablo
    [8, 15], // Asunción de la Virgen
    [10, 12], // Día de la Raza
    [11, 1], // Todos los Santos
    [11, 11], // Independencia de Cartagena
  ];

  const easter = easterSunday(year);
  const holidays: CivilDate[] = [];

  for (const [month, day] of fixed) {
    holidays.push({ year, month, day });
  }

  for (const [month, day] of emiliani) {
    holidays.push(nextMonday({ year, month, day }));
  }

  // Jueves y Viernes Santo no se trasladan.
  holidays.push(addDays(easter, -3));
  holidays.push(addDays(easter, -2));
  // Ascensión, Corpus Christi y Sagrado Corazón se celebran el lunes siguiente.
  holidays.push(nextMonday(addDays(easter, 43)));
  holidays.push(nextMonday(addDays(easter, 64)));
  holidays.push(nextMonday(addDays(easter, 71)));

  const unique = new Map<string, CivilDate>();
  for (const holiday of holidays) unique.set(civilToISO(holiday), holiday);
  return [...unique.values()].sort(compareCivil);
}

export function colombiaHolidaySet(year: number): Set<string> {
  return new Set(colombiaHolidays(year).map(civilToISO));
}

/** ¿Es domingo o festivo nacional en Colombia? */
export function isSundayOrHoliday(date: CivilDate): boolean {
  return dayOfWeek(date) === SUNDAY || colombiaHolidaySet(date.year).has(civilToISO(date));
}

/** Días hábiles (lunes a sábado, sin festivos) — el sábado es hábil en Colombia. */
export function isBusinessDay(date: CivilDate): boolean {
  const dow = dayOfWeek(date);
  if (dow === SUNDAY) return false;
  return !colombiaHolidaySet(date.year).has(civilToISO(date));
}

/** Cuenta días hábiles en el intervalo [from, to). */
export function businessDaysBetween(from: CivilDate, to: CivilDate): number {
  if (compareCivil(to, from) <= 0) return 0;
  let count = 0;
  let cursor = from;
  while (compareCivil(cursor, to) < 0) {
    if (isBusinessDay(cursor)) count += 1;
    cursor = addDays(cursor, 1);
  }
  return count;
}

/** Suma N días hábiles a una fecha. */
export function addBusinessDays(date: CivilDate, days: number): CivilDate {
  let cursor = date;
  let remaining = Math.trunc(days);
  const direction = remaining >= 0 ? 1 : -1;
  remaining = Math.abs(remaining);
  while (remaining > 0) {
    cursor = addDays(cursor, direction);
    if (isBusinessDay(cursor)) remaining -= 1;
  }
  return cursor;
}

/** Semestre (1: enero–junio, 2: julio–diciembre) al que pertenece una fecha. */
export function semesterOf(date: CivilDate): { year: number; semester: 1 | 2 } {
  return { year: date.year, semester: date.month <= 6 ? 1 : 2 };
}

/** Rango del semestre: [inicio, fin] inclusivo. */
export function semesterRange(
  year: number,
  semester: 1 | 2,
): { start: CivilDate; end: CivilDate } {
  return semester === 1
    ? { start: { year, month: 1, day: 1 }, end: { year, month: 6, day: 30 } }
    : { start: { year, month: 7, day: 1 }, end: { year, month: 12, day: 31 } };
}

/** Días calendario entre dos fechas, inclusivo en ambos extremos. */
export function inclusiveDaysBetween(from: CivilDate, to: CivilDate): number {
  const diff = diffDays(from, to);
  return diff < 0 ? 0 : diff + 1;
}

/** Año fiscal colombiano = año calendario. */
export function fiscalYearOf(date: CivilDate): number {
  return date.year;
}
