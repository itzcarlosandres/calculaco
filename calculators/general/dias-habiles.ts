import { z } from "zod";

import {
  addBusinessDays,
  businessDaysBetween,
  compareCivil,
  civilToISO,
  diffDays,
  isBusinessDay,
  type CivilDate,
} from "@/lib/dates";
import { formatNumber } from "@/lib/format";

import type { CalcResult, CalculatorDefinition } from "../types";
import {
  civilDateSchema,
  longDate,
  optionalCivilDateSchema,
  toCivilDate,
  weekdayName,
} from "./shared";

/**
 * Días hábiles en Colombia: cuenta días hábiles entre dos fechas o suma N días
 * hábiles a una fecha.
 *
 * Se apoyan en `businessDaysBetween` y `addBusinessDays` de `lib/dates`:
 * domingo y festivos nacionales no son hábiles; el sábado sí lo es.
 */

const modoSchema = z.enum(["contar", "sumar"]);

const inputSchema = z.object({
  modo: modoSchema,
  fechaInicio: civilDateSchema,
  fechaFin: optionalCivilDateSchema,
  dias: z.coerce.number().int().min(-10_000).max(10_000).optional(),
});

type Input = z.infer<typeof inputSchema>;
export type BusinessDaysMode = z.infer<typeof modoSchema>;

/** Días hábiles en el intervalo `[start, end)`. */
export function countBusinessDays(start: CivilDate, end: CivilDate): number {
  return businessDaysBetween(start, end);
}

/** Fecha resultante de sumar (o restar) días hábiles. */
export function shiftBusinessDays(start: CivilDate, days: number): CivilDate {
  return addBusinessDays(start, days);
}

function calculate(input: Input): CalcResult {
  const start = toCivilDate(input.fechaInicio);

  const notes = [
    "Un día hábil es de lunes a sábado y no es festivo nacional. El domingo nunca es hábil.",
    "El intervalo de conteo es [fecha inicial, fecha final): la fecha final no se cuenta. Si quieres incluirla, usa como fecha final el día siguiente.",
    "Los festivos se calculan con la Ley 51 de 1983 (fijos, trasladados al lunes y derivados de la Pascua) para el año de cada fecha.",
  ];

  if (input.modo === "contar") {
    if (!input.fechaFin || input.fechaFin.length === 0) {
      return {
        headline: [],
        breakdown: [],
        notes,
        warnings: [
          {
            message: "Para contar días hábiles necesitas la fecha final.",
            severity: "danger",
          },
        ],
      };
    }

    const end = toCivilDate(input.fechaFin);
    if (compareCivil(end, start) < 0) {
      return {
        headline: [],
        breakdown: [],
        notes,
        warnings: [
          {
            message:
              "La fecha final es anterior a la fecha inicial. Corrige el orden para contar los días hábiles.",
            severity: "danger",
          },
        ],
      };
    }

    const calendarDays = diffDays(start, end);
    const businessDays = countBusinessDays(start, end);
    const skippedDays = calendarDays - businessDays;

    return {
      headline: [
        {
          label: "Días hábiles",
          value: businessDays,
          format: "days",
          emphasis: "primary",
          hint: `Entre ${longDate(start)} y ${longDate(end)} (sin contar la fecha final)`,
        },
        {
          label: "Días calendario",
          value: calendarDays,
          format: "days",
        },
        {
          label: "Domingos y festivos",
          value: skippedDays,
          format: "days",
          hint: "Días del intervalo que no son hábiles",
        },
      ],
      breakdown: [
        { label: "Fecha inicial", value: `${longDate(start)} (${civilToISO(start)})`, format: "text" },
        { label: "Fecha final (no incluida)", value: `${longDate(end)} (${civilToISO(end)})`, format: "text" },
        { label: "Días calendario del intervalo", value: calendarDays, format: "days" },
        { label: "Días hábiles", value: businessDays, format: "days", total: true },
        { label: "Días no hábiles (domingos y festivos)", value: skippedDays, format: "days" },
      ],
      notes,
      warnings: [],
      summary: `Del ${longDate(start)} al ${longDate(end)} (sin incluir el último día) hay ${formatNumber(
        businessDays,
      )} días hábiles de ${formatNumber(calendarDays)} días calendario.`,
    };
  }

  if (input.dias === undefined) {
    return {
      headline: [],
      breakdown: [],
      notes,
      warnings: [
        {
          message: "Para sumar días hábiles necesitas indicar cuántos días sumar.",
          severity: "danger",
        },
      ],
    };
  }

  const { dias } = input;
  const result = shiftBusinessDays(start, dias);
  const calendarShift = diffDays(start, result);
  const skippedDays = Math.abs(calendarShift) - Math.abs(dias);
  const direction = dias >= 0 ? "después" : "antes";

  return {
    headline: [
      {
        label: "Fecha resultante",
        value: longDate(result),
        format: "text",
        emphasis: "primary",
        hint: `${weekdayName(result)} · ${civilToISO(result)}`,
      },
      {
        label: dias >= 0 ? "Días hábiles sumados" : "Días hábiles restados",
        value: Math.abs(dias),
        format: "days",
      },
      {
        label: "Días calendario desplazados",
        value: Math.abs(calendarShift),
        format: "days",
        hint: `${formatNumber(Math.abs(skippedDays))} días no hábiles omitidos`,
      },
    ],
    breakdown: [
      {
        label: "Fecha de partida",
        value: `${longDate(start)} (${civilToISO(start)}) · ${weekdayName(start)}`,
        format: "text",
      },
      {
        label: "Días hábiles a sumar",
        value: dias,
        format: "number",
        note: dias === 0 ? "Sin desplazamiento" : `Hacia ${direction} de la fecha de partida`,
      },
      {
        label: "Fecha resultante",
        value: `${longDate(result)} (${civilToISO(result)})`,
        format: "text",
        total: true,
        note: isBusinessDay(result) ? `${weekdayName(result)} hábil` : "Revisar: la fecha resultante no parece hábil",
      },
      {
        label: "Días calendario desplazados",
        value: Math.abs(calendarShift),
        format: "days",
      },
      {
        label: "Días no hábiles omitidos",
        value: Math.abs(skippedDays),
        format: "days",
      },
    ],
    notes,
    warnings:
      dias === 0
        ? [
            {
              message:
                "Sumaste 0 días hábiles: la fecha resultante es la misma fecha de partida.",
              severity: "info",
            },
          ]
        : [],
    summary: `${formatNumber(dias)} días hábiles ${direction} de ${longDate(
      start,
    )} = ${longDate(result)} (${weekdayName(result)}).`,
  };
}

export const diasHabilesCalculator: CalculatorDefinition<Input> = {
  slug: "dias-habiles",
  category: "herramientas",
  name: "Calculadora de días hábiles",
  shortDescription:
    "Cuenta los días hábiles entre dos fechas o suma N días hábiles a una fecha, sin domingos ni festivos.",
  intro:
    "Calcula plazos reales en Colombia: cuenta cuántos días hábiles hay entre dos fechas o averigua qué fecha resulta al sumar o restar un número de días hábiles. Excluye domingos y festivos nacionales (Ley 51 de 1983) y tiene en cuenta que el sábado es hábil.",
  heading: "Calculadora de días hábiles en Colombia",
  icon: "CalendarClock",
  engineKey: "business-days",
  fields: [
    {
      name: "modo",
      label: "¿Qué quieres hacer?",
      type: "select",
      required: true,
      defaultValue: "contar",
      options: [
        { value: "contar", label: "Contar días hábiles entre dos fechas" },
        { value: "sumar", label: "Sumar días hábiles a una fecha" },
      ],
    },
    {
      name: "fechaInicio",
      label: "Fecha inicial",
      type: "date",
      required: true,
      help: "En el modo sumar es la fecha de partida. Formato AAAA-MM-DD.",
    },
    {
      name: "fechaFin",
      label: "Fecha final",
      type: "date",
      help: "Solo para contar. No se cuenta: el intervalo es [inicial, final).",
    },
    {
      name: "dias",
      label: "Días hábiles a sumar",
      type: "integer",
      min: -10000,
      max: 10000,
      help: "Solo para sumar. Usa un número negativo para restar días hábiles.",
    },
  ],
  schema: inputSchema,
  params: [],
  calculate,
  formulas: [
    {
      title: "Conteo de días hábiles",
      expression: "hábiles = días del intervalo [inicio, fin) que no son domingo ni festivo",
      explanation:
        "Se recorre el intervalo día por día; sábado cuenta como hábil, domingo y festivo nacional no.",
    },
    {
      title: "Suma de días hábiles",
      expression: "fecha = inicio avanzando N días hábiles (saltando domingos y festivos)",
      explanation:
        "Se avanza un día de calendario por vez y se descuenta el contador solo cuando el día es hábil. Con N negativo se retrocede.",
    },
    {
      title: "Días no hábiles omitidos",
      expression: "omitidos = |días calendario desplazados| − |días hábiles|",
      explanation:
        "Mide cuántos domingos y festivos quedaron dentro del desplazamiento.",
    },
  ],
  examples: [
    {
      title: "Contar días hábiles de enero de 2026",
      inputs: {
        modo: "contar",
        fechaInicio: "2026-01-01",
        fechaFin: "2026-01-31",
      },
      result: "24 días hábiles de 30 días calendario",
      explanation:
        "Se descuentan 4 domingos y los festivos del 1 y el 12 de enero de 2026.",
    },
    {
      title: "Contar con el festivo de Navidad en medio",
      inputs: {
        modo: "contar",
        fechaInicio: "2026-12-21",
        fechaFin: "2026-12-28",
      },
      result: "5 días hábiles",
      explanation:
        "Se cuentan el 21, 22, 23, 24 y 26 de diciembre; el 25 es festivo y el 27 es domingo.",
    },
    {
      title: "Sumar 5 días hábiles al 23 de diciembre de 2026",
      inputs: {
        modo: "sumar",
        fechaInicio: "2026-12-23",
        dias: 5,
      },
      result: "30 de diciembre de 2026 (miércoles)",
      explanation:
        "El 24 cuenta, el 25 es festivo, el 26 cuenta (sábado hábil), el 27 es domingo, y el 28, 29 y 30 completan los cinco días.",
    },
  ],
  faqs: [
    {
      question: "¿El sábado es un día hábil en Colombia?",
      answer:
        "Para esta calculadora sí: hábil es de lunes a sábado, excluyendo domingos y festivos nacionales. Ten en cuenta que algunas entidades (por ejemplo, bancos) trabajan solo de lunes a viernes.",
    },
    {
      question: "¿La fecha final se cuenta?",
      answer:
        "No. El intervalo es [fecha inicial, fecha final): si quieres incluir la fecha final, usa como fecha final el día siguiente. Así lo reporta el resultado y lo explican las notas.",
    },
    {
      question: "¿Qué festivos se excluyen?",
      answer:
        "Los festivos nacionales de Colombia definidos por la Ley 51 de 1983: fijos, trasladados al lunes (Ley Emiliani) y derivados de la Pascua. No se excluyen festivos locales ni días no laborables por decretos extraordinarios.",
    },
    {
      question: "¿Cómo sumo días hábiles hacia atrás?",
      answer:
        "Escribe un número negativo en «Días hábiles a sumar». La herramienta retrocede saltando domingos y festivos, por ejemplo −3 para tres días hábiles antes.",
    },
    {
      question: "¿Qué pasa si sumo 0 días?",
      answer:
        "La fecha resultante es la misma fecha de partida y la herramienta lo advierte, porque sumar cero días hábiles no desplaza el plazo.",
    },
  ],
  sources: [
    {
      label: "Ley 51 de 1983",
      normativeRef:
        "Festivos nacionales, traslado al lunes (Ley Emiliani) y festivos derivados de la Pascua.",
    },
    {
      label: "Decreto 2663 de 1950 (Código Sustantivo del Trabajo)",
      normativeRef:
        "Descansos remunerados en dominicales y festivos: el domingo no es día hábil y el sábado no está excluido como día hábil.",
    },
  ],
  lastReviewedAt: "2026-12-03",
  related: ["dias-entre-fechas", "festivos-colombianos", "edad"],
};
