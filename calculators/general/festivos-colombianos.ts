import { z } from "zod";

import {
  addDays,
  civilToISO,
  colombiaHolidays,
  easterSunday,
  isSameCivil,
  isWeekend,
  nextMonday,
  type CivilDate,
} from "@/lib/dates";
import { formatNumber } from "@/lib/format";

import type { CalcResult, CalculatorDefinition } from "../types";
import { longDate, weekdayName } from "./shared";

/**
 * Festivos nacionales de Colombia para un año.
 *
 * El algoritmo vive en `lib/dates` (`colombiaHolidays` y `easterSunday`): aquí
 * solo se agrega el mapa de nombres en español y la marca de traslado por la
 * Ley 51 de 1983 (Ley Emiliani). No se duplica ni se corrige el cómputo.
 */

const MONTH_LABELS = [
  "Ene",
  "Feb",
  "Mar",
  "Abr",
  "May",
  "Jun",
  "Jul",
  "Ago",
  "Sep",
  "Oct",
  "Nov",
  "Dic",
];

type HolidayOrigin = "fijo" | "emiliani" | "pascua";

type HolidayMeta = {
  names: string[];
  origins: HolidayOrigin[];
  movedByEmiliani: boolean;
};

const FIXED_HOLIDAYS: Array<{ month: number; day: number; name: string }> = [
  { month: 1, day: 1, name: "Día de Año Nuevo" },
  { month: 5, day: 1, name: "Día del Trabajo" },
  { month: 7, day: 20, name: "Día de la Independencia" },
  { month: 8, day: 7, name: "Batalla de Boyacá" },
  { month: 12, day: 8, name: "Día de la Inmaculada Concepción" },
  { month: 12, day: 25, name: "Navidad" },
];

/** Festivos que la Ley 51 de 1983 traslada al lunes siguiente (Ley Emiliani). */
const EMILIANI_HOLIDAYS: Array<{ month: number; day: number; name: string }> = [
  { month: 1, day: 6, name: "Día de los Reyes Magos" },
  { month: 3, day: 19, name: "Día de San José" },
  { month: 6, day: 29, name: "San Pedro y San Pablo" },
  { month: 8, day: 15, name: "Asunción de la Virgen" },
  { month: 10, day: 12, name: "Día de la Raza" },
  { month: 11, day: 1, name: "Todos los Santos" },
  { month: 11, day: 11, name: "Independencia de Cartagena" },
];

export type ColombianHolidayEntry = {
  iso: string;
  date: CivilDate;
  /** Uno o más nombres: dos festivos pueden coincidir en la misma fecha. */
  names: string[];
  origins: HolidayOrigin[];
  movedByEmiliani: boolean;
  weekday: string;
  weekend: boolean;
};

/**
 * Lista de festivos nacionales del año con nombre, día de la semana y marca de
 * traslado. Reutiliza `colombiaHolidays` (fechas oficiales del algoritmo) y
 * `easterSunday` (para etiquetar Semana Santa, Ascensión, Corpus y Sagrado
 * Corazón).
 */
export function colombianHolidayEntries(year: number): ColombianHolidayEntry[] {
  const meta = new Map<string, HolidayMeta>();

  const register = (
    date: CivilDate,
    name: string,
    origin: HolidayOrigin,
    movedByEmiliani: boolean,
  ): void => {
    const iso = civilToISO(date);
    const current = meta.get(iso) ?? {
      names: [],
      origins: [],
      movedByEmiliani: false,
    };
    current.names.push(name);
    if (!current.origins.includes(origin)) current.origins.push(origin);
    current.movedByEmiliani = current.movedByEmiliani || movedByEmiliani;
    meta.set(iso, current);
  };

  for (const holiday of FIXED_HOLIDAYS) {
    register({ year, month: holiday.month, day: holiday.day }, holiday.name, "fijo", false);
  }

  for (const holiday of EMILIANI_HOLIDAYS) {
    const canonical: CivilDate = { year, month: holiday.month, day: holiday.day };
    const actual = nextMonday(canonical);
    register(actual, holiday.name, "emiliani", !isSameCivil(actual, canonical));
  }

  const easter = easterSunday(year);
  register(addDays(easter, -3), "Jueves Santo", "pascua", false);
  register(addDays(easter, -2), "Viernes Santo", "pascua", false);
  register(nextMonday(addDays(easter, 43)), "Ascensión del Señor", "pascua", true);
  register(nextMonday(addDays(easter, 64)), "Corpus Christi", "pascua", true);
  register(nextMonday(addDays(easter, 71)), "Sagrado Corazón de Jesús", "pascua", true);

  return colombiaHolidays(year).map((date) => {
    const iso = civilToISO(date);
    const info = meta.get(iso);
    return {
      iso,
      date,
      names: info?.names ?? ["Festivo nacional"],
      origins: info?.origins ?? [],
      movedByEmiliani: info?.movedByEmiliani ?? false,
      weekday: weekdayName(date),
      weekend: isWeekend(date),
    };
  });
}

function describeEntry(entry: ColombianHolidayEntry): string | undefined {
  const parts: string[] = [];
  if (entry.movedByEmiliani) {
    parts.push("Trasladado al lunes por la Ley 51 de 1983 (Ley Emiliani)");
  } else if (entry.origins.includes("pascua")) {
    parts.push("Semana Santa: esta fecha no se traslada");
  } else if (entry.origins.includes("fijo")) {
    parts.push("Fecha fija");
  }
  if (entry.weekend) parts.push(`Cae en ${entry.weekday}`);
  return parts.length > 0 ? parts.join(" · ") : undefined;
}

const inputSchema = z.object({
  anio: z.coerce.number().int().min(1984).max(2100),
});

type Input = z.infer<typeof inputSchema>;

function calculate(input: Input): CalcResult {
  const { anio } = input;
  const entries = colombianHolidayEntries(anio);
  const weekendEntries = entries.filter((entry) => entry.weekend);
  const movedEntries = entries.filter((entry) => entry.movedByEmiliani);

  const monthCounts = MONTH_LABELS.map(
    (_label, index) =>
      entries.filter((entry) => entry.date.month === index + 1).length,
  );

  const notes = [
    "Festivos calculados con la Ley 51 de 1983: fechas fijas, traslados al lunes (Ley Emiliani) y festivos derivados de la Pascua (Jueves y Viernes Santo, Ascensión, Corpus Christi y Sagrado Corazón de Jesús).",
    "Cuando dos festivos coinciden en la misma fecha se cuentan una sola vez: por eso algunos años tienen 17 días festivos en lugar de 18.",
    "No se incluyen festivos locales (fiestas patronales de municipios), días cívicos departamentales ni días no laborables declarados por decretos extraordinarios: esos casos deben confirmarse con la alcaldía o gobernación correspondiente.",
  ];

  if (weekendEntries.length > 0) {
    notes.push(
      `Festivos que caen en fin de semana en ${anio}: ${weekendEntries
        .map((entry) => `${entry.names.join(" / ")} (${longDate(entry.date)}, ${entry.weekday})`)
        .join("; ")}.`,
    );
  } else {
    notes.push(
      `En ${anio} ningún festivo nacional cae en sábado o domingo: todos se celebran entre semana.`,
    );
  }

  return {
    headline: [
      {
        label: "Días festivos en el año",
        value: entries.length,
        format: "number",
        emphasis: "primary",
        hint: `Colombia · ${anio}`,
      },
      {
        label: "Festivos en fin de semana",
        value: weekendEntries.length,
        format: "number",
      },
      {
        label: "Trasladados al lunes",
        value: movedEntries.length,
        format: "number",
        hint: "Ley 51 de 1983 (Ley Emiliani)",
      },
    ],
    breakdown: entries.map((entry) => ({
      label: entry.names.join(" / "),
      value: `${longDate(entry.date)} · ${entry.weekday}`,
      format: "text",
      note: describeEntry(entry),
    })),
    chart: {
      type: "bar",
      labels: MONTH_LABELS,
      series: [{ name: "Festivos nacionales", data: monthCounts }],
      valueFormat: "number",
      caption: `Festivos nacionales por mes en ${anio}`,
    },
    notes,
    warnings: [],
    summary: `En ${anio} hay ${formatNumber(entries.length)} días festivos nacionales; ${formatNumber(
      movedEntries.length,
    )} fueron trasladados al lunes y ${formatNumber(weekendEntries.length)} caen en fin de semana.`,
  };
}

export const festivosColombianosCalculator: CalculatorDefinition<Input> = {
  slug: "festivos-colombianos",
  category: "herramientas",
  name: "Festivos colombianos",
  shortDescription:
    "Lista los festivos nacionales de Colombia de cualquier año con su día de la semana y traslados.",
  intro:
    "Consulta los días festivos de Colombia para un año determinado, con su nombre en español, la fecha exacta, el día de la semana y si fue trasladado al lunes por la Ley 51 de 1983 (Ley Emiliani). También muestra qué festivos caen en fin de semana y cuántos días festivos tiene el año.",
  heading: "Festivos de Colombia por año",
  icon: "CalendarDays",
  engineKey: "colombian-holidays",
  fields: [
    {
      name: "anio",
      label: "Año",
      type: "integer",
      required: true,
      defaultValue: 2026,
      min: 1984,
      max: 2100,
      help: "La Ley 51 de 1983 rige desde 1984. Rango admitido: 1984 a 2100.",
    },
  ],
  schema: inputSchema,
  params: [],
  calculate,
  formulas: [
    {
      title: "Festivos de fecha fija",
      expression:
        "1 ene · 1 may · 20 jul · 7 ago · 8 dic · 25 dic (mismo día cada año)",
      explanation:
        "No se trasladan: se celebran en la fecha indicada aunque caigan entre semana.",
    },
    {
      title: "Traslado al lunes (Ley Emiliani)",
      expression: "festivo = lunes siguiente a la fecha original (si no es lunes)",
      explanation:
        "La Ley 51 de 1983 traslada al lunes los Reyes Magos, San José, San Pedro y San Pablo, la Asunción, el Día de la Raza, Todos los Santos y la Independencia de Cartagena.",
    },
    {
      title: "Festivos derivados de la Pascua",
      expression:
        "Jueves y Viernes Santo = Pascua − 3 y − 2 días; Ascensión, Corpus Christi y Sagrado Corazón = lunes siguientes a Pascua + 43, + 64 y + 71 días",
      explanation:
        "La Pascua se calcula con el computus gregoriano. Jueves y Viernes Santo no se trasladan; los otros tres se celebran el lunes.",
    },
    {
      title: "Domingo de Pascua (computus)",
      expression:
        "Pascua = primer domingo después de la primera luna llena de primavera boreal (algoritmo de Meeus/Jones/Butcher)",
      explanation:
        "Se usa el algoritmo gregoriano implementado en `lib/dates` (`easterSunday`).",
    },
  ],
  examples: [
    {
      title: "Festivos de 2025",
      inputs: { anio: 2025 },
      result:
        "17 días festivos · 1 en fin de semana (20 de julio) · 8 trasladados al lunes",
      explanation:
        "En 2025 San Pedro y San Pablo y Sagrado Corazón de Jesús coinciden el 30 de junio, por eso se cuentan 17 días.",
    },
    {
      title: "Festivos de 2026",
      inputs: { anio: 2026 },
      result: "18 días festivos · ninguno en fin de semana",
      explanation:
        "2026 no tiene coincidencias: el calendario suma 18 fechas festivas nacionales, todas entre semana.",
    },
    {
      title: "Reyes Magos trasladado",
      inputs: { anio: 2026 },
      result: "Día de los Reyes Magos: 12 de enero de 2026 (lunes)",
      explanation:
        "El 6 de enero de 2026 cae martes, por lo que la Ley Emiliani lo traslada al lunes 12 de enero.",
    },
  ],
  faqs: [
    {
      question: "¿Cuántos festivos tiene Colombia al año?",
      answer:
        "El calendario de la Ley 51 de 1983 combina 18 fechas entre fijas, trasladadas y derivadas de la Pascua. Cuando dos coinciden en el mismo día se cuentan una sola vez: en 2025, por ejemplo, el año tuvo 17 días festivos.",
    },
    {
      question: "¿Qué es la Ley Emiliani?",
      answer:
        "Es el nombre con el que se conoce la Ley 51 de 1983, que trasladó al lunes siguiente ciertos festivos religiosos y cívicos para crear fines de semana largos. Esta herramienta marca en cada festivo si fue trasladado.",
    },
    {
      question: "¿Se incluyen los festivos locales?",
      answer:
        "No. Solo se listan los festivos nacionales. Las fiestas patronales y otros días cívicos municipales o departamentales dependen de cada entidad territorial y no se pueden deducir del calendario nacional.",
    },
    {
      question: "¿Qué pasa si el festivo cae en domingo?",
      answer:
        "Los festivos de fecha fija no se trasladan: si caen en domingo, se celebran ese día. La herramienta los marca como festivo en fin de semana para que lo tengas en cuenta en tus plazos.",
    },
    {
      question: "¿Puedo consultar años anteriores a 1984?",
      answer:
        "No. La Ley 51 de 1983 rige desde 1984, por lo que el traslado al lunes y este calendario no aplican a años anteriores. El rango disponible es 1984 a 2100.",
    },
    {
      question: "¿Un festivo se paga con recargo si trabajo ese día?",
      answer:
        "Esta herramienta solo informa las fechas. La remuneración del trabajo en dominicales y festivos se rige por el Código Sustantivo del Trabajo y debe calcularse con la calculadora laboral correspondiente.",
    },
  ],
  sources: [
    {
      label: "Ley 51 de 1983",
      normativeRef:
        "Festivos nacionales de Colombia, traslado al lunes (Ley Emiliani) y festivos derivados de la Pascua.",
    },
    {
      label: "Decreto 2663 de 1950 (Código Sustantivo del Trabajo)",
      normativeRef:
        "Descansos remunerados en dominicales y festivos: reconoce el descanso remunerado en los días de fiesta nacional.",
    },
    {
      label: "Computus gregoriano (algoritmo de Meeus/Jones/Butcher)",
      normativeRef:
        "Cálculo del Domingo de Pascua implementado en `lib/dates` (`easterSunday`); no se duplica en la calculadora.",
    },
  ],
  lastReviewedAt: "2026-12-03",
  related: ["dias-habiles", "dias-entre-fechas", "edad"],
};
