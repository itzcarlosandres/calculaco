import { z } from "zod";

import {
  addYears,
  civilToISO,
  compareCivil,
  diffDays,
  diffMonthsAndDays,
  type CivilDate,
} from "@/lib/dates";
import { formatNumber } from "@/lib/format";

import type { CalcContext, CalcResult, CalculatorDefinition } from "../types";
import {
  civilDateSchema,
  longDate,
  optionalCivilDateSchema,
  toCivilDate,
} from "./shared";

/**
 * Calculadora de edad exacta (años, meses y días) y próximos cumpleaños.
 *
 * La edad se calcula con meses calendario completos (no con promedios de días):
 * un año se cumple el mismo día y mes del año siguiente. La fecha de referencia
 * es una fecha civil de Colombia (UTC−5, sin horario de verano), nunca un
 * instante.
 */

const inputSchema = z.object({
  fechaNacimiento: civilDateSchema,
  fechaReferencia: optionalCivilDateSchema,
});

type Input = z.infer<typeof inputSchema>;

export type AgeResult = {
  years: number;
  /** Meses adicionales después de los años cumplidos (0–11). */
  months: number;
  /** Días adicionales después de los meses completos. */
  days: number;
  /** Meses calendario completos entre las dos fechas. */
  totalMonths: number;
  totalDays: number;
  totalWeeks: number;
  nextBirthdays: Array<{
    date: CivilDate;
    iso: string;
    age: number;
    daysUntil: number;
  }>;
};

const INVALID_AGE: AgeResult = {
  years: 0,
  months: 0,
  days: 0,
  totalMonths: 0,
  totalDays: 0,
  totalWeeks: 0,
  nextBirthdays: [],
};

/** Edad cumplida entre dos fechas civiles (`reference` >= `birth`). */
export function computeAge(birth: CivilDate, reference: CivilDate): AgeResult {
  if (compareCivil(reference, birth) < 0) return INVALID_AGE;

  const { months, days } = diffMonthsAndDays(birth, reference);
  const years = Math.floor(months / 12);
  const remainingMonths = months % 12;
  const totalDays = diffDays(birth, reference);

  const nextBirthdays: AgeResult["nextBirthdays"] = [];
  for (let index = 0; index < 3; index += 1) {
    const age = years + 1 + index;
    // `addYears` ajusta el 29 de febrero al 28 de febrero en años no bisiestos.
    const date = addYears(birth, age);
    nextBirthdays.push({
      date,
      iso: civilToISO(date),
      age,
      daysUntil: diffDays(reference, date),
    });
  }

  return {
    years,
    months: remainingMonths,
    days,
    totalMonths: months,
    totalDays,
    totalWeeks: Math.floor(totalDays / 7),
    nextBirthdays,
  };
}

function calculate(input: Input, context: CalcContext): CalcResult {
  const birth = toCivilDate(input.fechaNacimiento);
  const referenceISO =
    input.fechaReferencia && input.fechaReferencia.length > 0
      ? input.fechaReferencia
      : civilToISO(context.referenceDate);
  const reference = toCivilDate(referenceISO);

  const notes = [
    "La edad se cuenta por meses calendario completos, no por un promedio de días por mes.",
    "Si naciste un 29 de febrero, en los años no bisiestos la fecha aniversario se muestra el 28 de febrero (último día del mes). La Registraduría puede registrar el aniversario en otra convención: confirma tu caso.",
    "Colombia usa UTC−5 todo el año (sin horario de verano); las fechas se tratan como días de calendario.",
  ];

  if (compareCivil(reference, birth) < 0) {
    return {
      headline: [],
      breakdown: [],
      notes,
      warnings: [
        {
          message:
            "La fecha de referencia no puede ser anterior a la fecha de nacimiento.",
          severity: "danger",
        },
      ],
    };
  }

  const result = computeAge(birth, reference);
  const [nextBirthday] = result.nextBirthdays;
  const birthdayHint =
    nextBirthday.daysUntil === 0
      ? "Es hoy"
      : `En ${formatNumber(nextBirthday.daysUntil)} días`;

  const breakdown: CalcResult["breakdown"] = [
    {
      label: "Años cumplidos",
      value: result.years,
      format: "number",
    },
    {
      label: "Meses adicionales",
      value: result.months,
      format: "number",
    },
    {
      label: "Días adicionales",
      value: result.days,
      format: "number",
    },
    {
      label: "Meses calendario cumplidos",
      value: result.totalMonths,
      format: "number",
    },
    {
      label: "Semanas completas",
      value: result.totalWeeks,
      format: "number",
    },
    {
      label: "Días transcurridos",
      value: result.totalDays,
      format: "days",
    },
    ...result.nextBirthdays.map((birthday) => ({
      label: `Cumpleaños de ${birthday.age} años`,
      value: `${longDate(birthday.date)} (${birthday.iso})`,
      format: "text" as const,
      note:
        birthday.daysUntil === 0
          ? "Es hoy"
          : `Faltan ${formatNumber(birthday.daysUntil)} días`,
    })),
  ];

  return {
    headline: [
      {
        label: "Edad",
        value: `${result.years} años, ${result.months} meses y ${result.days} días`,
        format: "text",
        emphasis: "primary",
        hint: `Entre el ${longDate(birth)} y el ${longDate(reference)}`,
      },
      {
        label: "Días transcurridos",
        value: result.totalDays,
        format: "days",
      },
      {
        label: "Próximo cumpleaños",
        value: longDate(nextBirthday.date),
        format: "text",
        hint: birthdayHint,
      },
    ],
    breakdown,
    notes,
    warnings: [],
    summary: `${result.years} años, ${result.months} meses y ${result.days} días. Próximo cumpleaños: ${longDate(
      nextBirthday.date,
    )} (${birthdayHint.toLowerCase()}).`,
  };
}

export const edadCalculator: CalculatorDefinition<Input> = {
  slug: "edad",
  category: "herramientas",
  name: "Calculadora de edad",
  shortDescription:
    "Calcula tu edad exacta en años, meses y días, los días vividos y tus próximos cumpleaños.",
  intro:
    "Conoce tu edad exacta a cualquier fecha de referencia: años, meses y días cumplidos, días transcurridos desde el nacimiento y las fechas de tus próximos cumpleaños. Es útil para trámites, requisitos de edad, pensiones y para saber cuántos días faltan para tu cumpleaños.",
  heading: "Calculadora de edad exacta en Colombia",
  icon: "Cake",
  engineKey: "age",
  fields: [
    {
      name: "fechaNacimiento",
      label: "Fecha de nacimiento",
      type: "date",
      required: true,
      help: "Según tu registro civil. Formato AAAA-MM-DD.",
    },
    {
      name: "fechaReferencia",
      label: "Fecha de referencia",
      type: "date",
      help: "Fecha a la que quieres calcular la edad. Si la dejas vacía se usa la fecha de cálculo (hoy en Colombia).",
    },
  ],
  schema: inputSchema,
  params: [],
  calculate,
  formulas: [
    {
      title: "Edad en años, meses y días",
      expression: "edad = meses calendario completos ÷ 12; resto = meses; días = resto del mes",
      explanation:
        "Se cuentan meses completos entre el nacimiento y la referencia (el mismo día del mes, o el último día si el mes es más corto) y luego los días adicionales.",
    },
    {
      title: "Días transcurridos",
      expression: "días = referencia − nacimiento (en días de calendario)",
      explanation:
        "Cada día del calendario cuenta una vez, sin importar horas ni zonas horarias.",
    },
    {
      title: "Próximo cumpleaños",
      expression: "próximo = nacimiento + (años cumplidos + 1)",
      explanation:
        "El siguiente aniversario se obtiene sumando un año a la fecha de nacimiento; el 29 de febrero se ajusta al 28 de febrero en años no bisiestos.",
    },
  ],
  examples: [
    {
      title: "Edad de una persona nacida el 15 de mayo de 1990 al 3 de diciembre de 2026",
      inputs: {
        fechaNacimiento: "1990-05-15",
        fechaReferencia: "2026-12-03",
      },
      result: "36 años, 6 meses y 18 días · 13.351 días vividos",
      explanation:
        "Del 15 de mayo de 1990 al 15 de noviembre de 2026 hay 438 meses; del 15 de noviembre al 3 de diciembre hay 18 días.",
    },
    {
      title: "Nacido un 29 de febrero (año bisiesto)",
      inputs: {
        fechaNacimiento: "2000-02-29",
        fechaReferencia: "2026-12-03",
      },
      result: "26 años, 9 meses y 4 días · próximo cumpleaños: 28 de febrero de 2027",
      explanation:
        "En 2027 no hay 29 de febrero, por lo que el aniversario se ajusta al 28 de febrero.",
    },
    {
      title: "Edad al día del cumpleaños",
      inputs: {
        fechaNacimiento: "2000-05-15",
        fechaReferencia: "2026-05-15",
      },
      result: "26 años, 0 meses y 0 días",
      explanation:
        "El día del cumpleaños la edad ya está cumplida y los meses y días adicionales son cero.",
    },
  ],
  faqs: [
    {
      question: "¿Cómo se calcula la edad exacta?",
      answer:
        "Se cuentan los meses calendario completos entre la fecha de nacimiento y la fecha de referencia. Los años son los bloques de doce meses; los meses y días restantes completan el resultado. No se usa el promedio de 30 días por mes.",
    },
    {
      question: "¿Qué pasa si nací un 29 de febrero?",
      answer:
        "En los años no bisiestos el 29 de febrero no existe, así que la fecha de aniversario que muestra la herramienta se ajusta al 28 de febrero. Si tu registro usa otra convención, puedes usar una fecha de referencia distinta para verificar el resultado.",
    },
    {
      question: "¿Por qué el próximo cumpleaños puede caer en otra fecha?",
      answer:
        "Porque la fecha se calcula sumando un año calendario al nacimiento. Si el día original no existe en el año siguiente (29 de febrero), se toma el último día del mes.",
    },
    {
      question: "¿La edad cambia según la zona horaria del servidor?",
      answer:
        "No. La herramienta trabaja con fechas civiles de Colombia (UTC−5, sin horario de verano) y nunca convierte la fecha a un instante, por lo que el resultado es el mismo en cualquier equipo.",
    },
    {
      question: "¿Puedo calcular la edad para una fecha futura?",
      answer:
        "Sí, siempre que la fecha de referencia no sea anterior al nacimiento. Si es anterior, la calculadora no devuelve cifras y muestra una advertencia.",
    },
  ],
  sources: [
    {
      label: "Calendario gregoriano y fechas civiles de Colombia",
      normativeRef:
        "Operación aritmética de calendario. Colombia usa UTC−5 todo el año, sin horario de verano.",
    },
    {
      label: "Registro civil de nacimiento",
      normativeRef:
        "La fecha de nacimiento válida es la que consta en el registro civil; esta herramienta no reemplaza ese documento.",
    },
  ],
  lastReviewedAt: "2026-12-03",
  related: ["dias-entre-fechas", "dias-habiles", "festivos-colombianos"],
};
