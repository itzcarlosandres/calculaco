import { z } from "zod";

import {
  addDays,
  businessDaysBetween,
  compareCivil,
  diffDays,
  diffMonthsAndDays,
  inclusiveDaysBetween,
  type CivilDate,
} from "@/lib/dates";
import { formatNumber } from "@/lib/format";

import type { CalcResult, CalculatorDefinition } from "../types";
import { civilDateSchema, longDate, toCivilDate } from "./shared";

/**
 * Diferencia entre dos fechas civiles: días calendario, días hábiles, semanas,
 * meses y años.
 *
 * El conteo puede ser exclusivo (`[inicio, fin)`, comportamiento por defecto)
 * o inclusivo (ambos extremos). En Colombia el sábado es día hábil y el domingo
 * no; se excluyen los festivos nacionales de la Ley 51 de 1983.
 */

const conteoSchema = z.enum(["exclusivo", "inclusivo"]);

const inputSchema = z.object({
  fechaInicio: civilDateSchema,
  fechaFin: civilDateSchema,
  conteo: conteoSchema,
});

type Input = z.infer<typeof inputSchema>;
export type CountMode = z.infer<typeof conteoSchema>;

export type DateDifferenceResult = {
  calendarDays: number;
  businessDays: number;
  weeks: number;
  weekDays: number;
  /** Meses calendario completos. */
  months: number;
  years: number;
  remainingMonths: number;
  remainingDays: number;
};

/**
 * Diferencia entre dos fechas civiles. Devuelve `null` si la fecha final es
 * anterior a la inicial (el motor no invierte el intervalo en silencio).
 */
export function computeDateDifference(
  start: CivilDate,
  end: CivilDate,
  mode: CountMode,
): DateDifferenceResult | null {
  if (compareCivil(end, start) < 0) return null;

  const exclusiveDays = diffDays(start, end);
  const calendarDays =
    mode === "inclusivo" ? inclusiveDaysBetween(start, end) : exclusiveDays;

  // El conteo inclusivo de días hábiles agrega el día final al intervalo.
  const businessDays =
    mode === "inclusivo"
      ? businessDaysBetween(start, addDays(end, 1))
      : businessDaysBetween(start, end);

  const { months, days } = diffMonthsAndDays(start, end);

  return {
    calendarDays,
    businessDays,
    weeks: Math.floor(calendarDays / 7),
    weekDays: calendarDays % 7,
    months,
    years: Math.floor(months / 12),
    remainingMonths: months % 12,
    remainingDays: days,
  };
}

function calculate(input: Input): CalcResult {
  const start = toCivilDate(input.fechaInicio);
  const end = toCivilDate(input.fechaFin);
  const mode = input.conteo;

  const notes = [
    "Conteo exclusivo: cuenta los días desde la fecha inicial hasta el día anterior a la fecha final, es decir, el intervalo [inicio, fin).",
    "Conteo inclusivo: cuenta ambos extremos. Si ambas fechas son iguales, el resultado es 1 día calendario.",
    "Los días hábiles excluyen domingos y festivos nacionales. En Colombia el sábado se considera hábil para este cálculo.",
    "Los meses y años se informan como periodos calendario completos y no cambian con la opción de conteo; solo cambian los conteos de días y semanas.",
  ];

  if (compareCivil(end, start) < 0) {
    return {
      headline: [],
      breakdown: [],
      notes,
      warnings: [
        {
          message:
            "La fecha final es anterior a la fecha inicial. Corrige el orden para obtener la diferencia.",
          severity: "danger",
        },
      ],
    };
  }

  const result = computeDateDifference(start, end, mode);
  if (!result) {
    return {
      headline: [],
      breakdown: [],
      notes,
      warnings: [
        {
          message: "No fue posible calcular la diferencia entre las fechas.",
          severity: "danger",
        },
      ],
    };
  }

  const modeLabel = mode === "inclusivo" ? "inclusivo" : "exclusivo";
  const businessHint =
    result.businessDays === 1
      ? "1 día hábil"
      : `${formatNumber(result.businessDays)} días hábiles`;

  return {
    headline: [
      {
        label: "Días calendario",
        value: result.calendarDays,
        format: "days",
        emphasis: "primary",
        hint: `Conteo ${modeLabel} entre ${longDate(start)} y ${longDate(end)}`,
      },
      {
        label: "Días hábiles",
        value: result.businessDays,
        format: "days",
        hint: businessHint,
      },
      {
        label: "Semanas completas",
        value: result.weeks,
        format: "number",
        hint: `${formatNumber(result.weekDays)} día(s) adicional(es)`,
      },
    ],
    breakdown: [
      {
        label: `Días calendario (${modeLabel})`,
        value: result.calendarDays,
        format: "days",
      },
      {
        label: "Días hábiles (sin domingos ni festivos)",
        value: result.businessDays,
        format: "days",
      },
      {
        label: "Semanas y días",
        value: `${formatNumber(result.weeks)} semanas y ${formatNumber(result.weekDays)} día(s)`,
        format: "text",
      },
      {
        label: "Meses calendario completos",
        value: result.months,
        format: "number",
        note: `${formatNumber(result.remainingMonths)} mes(es) y ${formatNumber(result.remainingDays)} día(s)`,
      },
      {
        label: "Años calendario completos",
        value: result.years,
        format: "number",
      },
    ],
    notes,
    warnings: [],
    summary: `Entre ${longDate(start)} y ${longDate(end)}: ${formatNumber(
      result.calendarDays,
    )} días calendario (${modeLabel}), ${formatNumber(
      result.businessDays,
    )} hábiles, ${formatNumber(result.weeks)} semanas.`,
  };
}

export const diasEntreFechasCalculator: CalculatorDefinition<Input> = {
  slug: "dias-entre-fechas",
  category: "herramientas",
  name: "Días entre fechas",
  shortDescription:
    "Calcula días calendario, días hábiles, semanas, meses y años entre dos fechas.",
  intro:
    "Mide el tiempo entre dos fechas con el conteo que necesites: días calendario, días hábiles (sin domingos ni festivos colombianos), semanas completas, meses y años. Puedes elegir si cuentas ambos extremos o solo uno, lo que evita errores en plazos, contratos y trámites.",
  heading: "Calculadora de días entre fechas en Colombia",
  icon: "CalendarRange",
  engineKey: "date-difference",
  fields: [
    {
      name: "fechaInicio",
      label: "Fecha inicial",
      type: "date",
      required: true,
      help: "Primera fecha del intervalo. Formato AAAA-MM-DD.",
    },
    {
      name: "fechaFin",
      label: "Fecha final",
      type: "date",
      required: true,
      help: "Segunda fecha del intervalo. Formato AAAA-MM-DD.",
    },
    {
      name: "conteo",
      label: "Forma de conteo",
      type: "select",
      required: true,
      defaultValue: "exclusivo",
      options: [
        {
          value: "exclusivo",
          label: "Exclusivo (no cuenta el día final)",
        },
        {
          value: "inclusivo",
          label: "Inclusivo (cuenta ambos extremos)",
        },
      ],
    },
  ],
  schema: inputSchema,
  params: [],
  calculate,
  formulas: [
    {
      title: "Días calendario (exclusivo)",
      expression: "días = fecha_final − fecha_inicial",
      explanation:
        "Diferencia en días del calendario sin contar la fecha final.",
    },
    {
      title: "Días calendario (inclusivo)",
      expression: "días = (fecha_final − fecha_inicial) + 1",
      explanation:
        "Se suma un día para incluir el extremo final del intervalo.",
    },
    {
      title: "Días hábiles",
      expression: "hábiles = días del intervalo que no son domingo ni festivo",
      explanation:
        "Se excluyen los domingos y los festivos nacionales de la Ley 51 de 1983; los sábados cuentan como hábiles.",
    },
    {
      title: "Semanas completas",
      expression: "semanas = ⌊días calendario ÷ 7⌋; resto = días calendario mod 7",
      explanation:
        "El residuo indica los días que sobran de la última semana.",
    },
    {
      title: "Meses y años calendario",
      expression: "meses = meses completos; años = ⌊meses ÷ 12⌋",
      explanation:
        "Se cuentan periodos de calendario, no promedios de días.",
    },
  ],
  examples: [
    {
      title: "Diciembre completo, conteo exclusivo",
      inputs: {
        fechaInicio: "2026-12-01",
        fechaFin: "2026-12-31",
        conteo: "exclusivo",
      },
      result: "30 días calendario · 24 días hábiles · 4 semanas",
      explanation:
        "Del 1 al 31 de diciembre hay 30 días si no se cuenta el 31; se descuentan 4 domingos y los festivos del 8 y el 25 de diciembre.",
    },
    {
      title: "El mismo intervalo, conteo inclusivo",
      inputs: {
        fechaInicio: "2026-12-01",
        fechaFin: "2026-12-31",
        conteo: "inclusivo",
      },
      result: "31 días calendario · 25 días hábiles",
      explanation:
        "El conteo inclusivo agrega el 31 de diciembre, que es jueves y día hábil en 2026.",
    },
    {
      title: "Un año calendario completo",
      inputs: {
        fechaInicio: "2025-01-01",
        fechaFin: "2026-01-01",
        conteo: "exclusivo",
      },
      result: "365 días calendario · 12 meses · 1 año",
      explanation:
        "2025 no es bisiesto: el año calendario completo tiene 365 días.",
    },
  ],
  faqs: [
    {
      question: "¿Qué diferencia hay entre conteo inclusivo y exclusivo?",
      answer:
        "El exclusivo no cuenta el día final: del 1 al 2 de diciembre hay 1 día. El inclusivo cuenta ambos extremos: del 1 al 2 de diciembre hay 2 días. Elige según cómo esté redactado tu plazo o contrato.",
    },
    {
      question: "¿Los sábados cuentan como días hábiles?",
      answer:
        "Sí. Para esta herramienta el sábado es hábil y el domingo no, y se descuentan los festivos nacionales. Algunas entidades financieras usan solo días hábiles de lunes a viernes: verifica la regla de tu trámite.",
    },
    {
      question: "¿Qué festivos se descuentan?",
      answer:
        "Los festivos nacionales de Colombia definidos por la Ley 51 de 1983 (incluye los trasladados al lunes y los derivados de la Pascua). No se incluyen festivos locales ni días no laborables por decretos extraordinarios.",
    },
    {
      question: "¿Por qué los meses y años no dependen del conteo?",
      answer:
        "Porque son periodos de calendario entre las dos fechas: un mes se completa el mismo día del mes siguiente. La opción inclusiva/exclusiva solo afecta los conteos de días y semanas.",
    },
    {
      question: "¿Qué pasa si la fecha final es anterior a la inicial?",
      answer:
        "La calculadora no invierte las fechas: muestra una advertencia y no devuelve cifras para evitar resultados ambiguos.",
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
        "Descansos remunerados y días de fiesta: el sábado no es domingo ni festivo, por lo que se considera hábil en este cálculo.",
    },
  ],
  lastReviewedAt: "2026-12-03",
  related: ["dias-habiles", "edad", "festivos-colombianos"],
};
