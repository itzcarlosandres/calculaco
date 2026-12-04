import { z } from "zod";

import { formatPercentValue } from "@/lib/format";
import { formatCop, roundTo } from "@/lib/money";

import {
  type CalcContext,
  type CalcResult,
  type CalculatorDefinition,
  type ParamRequirement,
} from "../types";
import { blockedIfMissing, hourValue } from "./b-shared";

/**
 * Calculadora de valor de la hora laboral (Colombia).
 *
 * Divisor mensual de horas: (jornada semanal ÷ 6) × 30. La jornada semanal se
 * toma del parámetro `jornada-semanal-horas`, cuya reducción gradual proviene de
 * la Ley 2101 de 2021 (de 48 a 42 horas semanales).
 *
 * Los recargos (nocturno, dominical/festivo, extra diurna, extra nocturna y sus
 * combinaciones dominicales) se leen de los parámetros legales del periodo; el
 * motor no supone porcentajes. Los valores de hora se redondean al peso con
 * HALF_UP.
 */

const PARAMS: ParamRequirement[] = [
  { key: "jornada-semanal-horas", label: "Jornada semanal de trabajo (horas)", required: true },
  { key: "recargo-nocturno", label: "Recargo por trabajo nocturno (%)", required: true },
  { key: "recargo-dominical-festivo", label: "Recargo por trabajo dominical o festivo (%)", required: true },
  { key: "hora-extra-diurna", label: "Recargo por hora extra diurna (%)", required: true },
  { key: "hora-extra-nocturna", label: "Recargo por hora extra nocturna (%)", required: true },
  {
    key: "hora-extra-dominical-diurna",
    label: "Recargo por hora extra dominical diurna (%)",
    required: true,
  },
  {
    key: "hora-extra-dominical-nocturna",
    label: "Recargo por hora extra dominical nocturna (%)",
    required: true,
  },
];

const inputSchema = z.object({
  salarioMensual: z.coerce.number().finite().min(0).max(1_000_000_000_000),
});

type Input = z.infer<typeof inputSchema>;

function calculate(input: Input, context: CalcContext): CalcResult {
  const blocked = blockedIfMissing(context, PARAMS);
  if (blocked) return blocked;

  const jornada = context.valueOf("jornada-semanal-horas");
  const recargoNocturno = context.valueOf("recargo-nocturno");
  const recargoDominical = context.valueOf("recargo-dominical-festivo");
  const extraDiurna = context.valueOf("hora-extra-diurna");
  const extraNocturna = context.valueOf("hora-extra-nocturna");
  const extraDominicalDiurna = context.valueOf("hora-extra-dominical-diurna");
  const extraDominicalNocturna = context.valueOf("hora-extra-dominical-nocturna");

  const warnings: CalcResult["warnings"] = [];
  const notes: string[] = [];

  const divisor = roundTo((jornada / 6) * 30, 2);
  const horaOrdinaria = hourValue(input.salarioMensual, divisor);
  const horaNocturna = hourValue(input.salarioMensual, divisor, recargoNocturno);
  const horaDominical = hourValue(input.salarioMensual, divisor, recargoDominical);
  const horaExtraDiurna = hourValue(input.salarioMensual, divisor, extraDiurna);
  const horaExtraNocturna = hourValue(input.salarioMensual, divisor, extraNocturna);
  const horaExtraDominicalDiurna = hourValue(
    input.salarioMensual,
    divisor,
    extraDominicalDiurna,
  );
  const horaExtraDominicalNocturna = hourValue(
    input.salarioMensual,
    divisor,
    extraDominicalNocturna,
  );
  const valorDia = roundTo(input.salarioMensual / 30, 2);

  if (jornada <= 0) {
    warnings.push({
      message:
        "La jornada semanal configurada debe ser mayor que cero para calcular el divisor de horas.",
      severity: "danger",
    });
  }

  if (jornada > 48) {
    warnings.push({
      message:
        "La jornada semanal configurada supera 48 horas. Verifica el parámetro de jornada: la Ley 2101 de 2021 ordena una reducción gradual de la jornada máxima.",
      severity: "warning",
    });
  }

  notes.push(
    "Divisor mensual: (jornada semanal ÷ 6) × 30. Es el divisor que usa la nómina colombiana para pasar el sueldo mensual a valor de hora, con la jornada semanal legalmente vigente (Ley 2101 de 2021).",
  );
  notes.push(
    "Los recargos se toman de los parámetros legales del periodo. No se suponen porcentajes: si falta alguno, el cálculo se bloquea.",
  );
  notes.push(
    "El salario base es el salario ordinario mensual y no incluye el auxilio de transporte. Redondeo: cada valor de hora se calcula con aritmética decimal y se redondea al peso con HALF_UP.",
  );

  return {
    headline: [
      {
        label: "Valor de la hora ordinaria",
        value: horaOrdinaria,
        format: "currency",
        emphasis: "primary",
        hint: `Divisor de ${divisor} horas al mes`,
      },
      {
        label: "Hora extra diurna",
        value: horaExtraDiurna,
        format: "currency",
        emphasis: "neutral",
        hint: `Recargo del ${formatPercentValue(extraDiurna)}`,
      },
      {
        label: "Hora nocturna",
        value: horaNocturna,
        format: "currency",
        emphasis: "neutral",
        hint: `Recargo del ${formatPercentValue(recargoNocturno)}`,
      },
    ],
    breakdown: [
      { label: "Salario mensual", value: input.salarioMensual, format: "currency" },
      { label: "Jornada semanal (horas)", value: jornada, format: "number" },
      { label: "Divisor de horas mensuales", value: divisor, format: "number" },
      { label: "Valor del día", value: valorDia, format: "currency" },
      { label: "Hora ordinaria", value: horaOrdinaria, format: "currency", total: true },
      {
        label: `Hora nocturna (recargo ${formatPercentValue(recargoNocturno)})`,
        value: horaNocturna,
        format: "currency",
        indent: true,
      },
      {
        label: `Hora dominical o festiva (recargo ${formatPercentValue(recargoDominical)})`,
        value: horaDominical,
        format: "currency",
        indent: true,
      },
      {
        label: `Hora extra diurna (recargo ${formatPercentValue(extraDiurna)})`,
        value: horaExtraDiurna,
        format: "currency",
        indent: true,
      },
      {
        label: `Hora extra nocturna (recargo ${formatPercentValue(extraNocturna)})`,
        value: horaExtraNocturna,
        format: "currency",
        indent: true,
      },
      {
        label: `Hora extra dominical diurna (recargo ${formatPercentValue(extraDominicalDiurna)})`,
        value: horaExtraDominicalDiurna,
        format: "currency",
        indent: true,
      },
      {
        label: `Hora extra dominical nocturna (recargo ${formatPercentValue(extraDominicalNocturna)})`,
        value: horaExtraDominicalNocturna,
        format: "currency",
        indent: true,
      },
    ],
    notes,
    warnings,
    summary: `Salario ${formatCop(input.salarioMensual)} ÷ ${divisor} horas = ${formatCop(horaOrdinaria)} la hora ordinaria; extra diurna ${formatCop(horaExtraDiurna)}; nocturna ${formatCop(horaNocturna)}.`,
  };
}

export const hourlyRateCalculator: CalculatorDefinition<Input> = {
  slug: "valor-hora-laboral",
  category: "laboral",
  name: "Calculadora de valor de la hora laboral",
  shortDescription:
    "Calcula la hora ordinaria, nocturna, dominical/festiva y las horas extra con sus recargos.",
  intro:
    "Convierte el salario mensual en valor de hora y aplica los recargos legales por trabajo nocturno, dominical o festivo y horas extra. Usa el divisor de nómina (jornada semanal ÷ 6 × 30) y los porcentajes verificados del periodo, incluida la reducción gradual de la jornada de la Ley 2101 de 2021.",
  heading: "Valor de la hora en Colombia: ordinaria, nocturna, dominical y extra",
  icon: "Clock",
  engineKey: "hourly-rate",
  fields: [
    {
      name: "salarioMensual",
      label: "Salario mensual",
      type: "currency",
      required: true,
      defaultValue: 3000000,
      placeholder: "3.000.000",
      help: "Salario ordinario mensual, sin auxilio de transporte.",
    },
  ],
  schema: inputSchema,
  params: PARAMS,
  calculate,
  formulas: [
    {
      title: "Divisor de horas mensuales",
      expression: "divisor = (jornada semanal ÷ 6) × 30",
      explanation:
        "Con 42 horas semanales el divisor es 210 horas al mes. La jornada semanal proviene del parámetro legal vigente (Ley 2101 de 2021).",
    },
    {
      title: "Hora ordinaria",
      expression: "hora ordinaria = salario mensual ÷ divisor",
      explanation: "El valor se redondea al peso con HALF_UP.",
    },
    {
      title: "Hora con recargo",
      expression: "hora = hora ordinaria × (1 + recargo ÷ 100)",
      explanation:
        "El recargo nocturno, dominical/festivo o de hora extra se toma de los parámetros legales del periodo.",
    },
    {
      title: "Recargos combinados",
      expression: "hora extra dominical = hora ordinaria × (1 + recargo combinado ÷ 100)",
      explanation:
        "Las horas extra dominicales diurnas y nocturnas tienen recargos propios, también parametrizados.",
    },
  ],
  examples: [
    {
      title: "Salario de 3.000.000 con jornada de 42 horas",
      inputs: { salarioMensual: 3000000 },
      result: "Hora ordinaria: 14.286",
      explanation:
        "Divisor 210 horas: 3.000.000 ÷ 210 = 14.285,71 → 14.286 con HALF_UP.",
    },
    {
      title: "Hora extra diurna con recargo del 25 %",
      inputs: { salarioMensual: 3000000 },
      result: "17.857",
      explanation: "14.285,71 × 1,25 = 17.857,14 → 17.857.",
    },
    {
      title: "Hora nocturna con recargo del 35 %",
      inputs: { salarioMensual: 3000000 },
      result: "19.286",
      explanation: "14.285,71 × 1,35 = 19.285,71 → 19.286.",
    },
    {
      title: "Hora extra nocturna con recargo del 75 %",
      inputs: { salarioMensual: 3000000 },
      result: "25.000",
      explanation: "14.285,71 × 1,75 = 25.000 exactos.",
    },
  ],
  faqs: [
    {
      question: "¿Cómo se calcula el valor de la hora en Colombia?",
      answer:
        "Se divide el salario mensual entre el divisor de horas del mes. El divisor se obtiene multiplicando por 30 la jornada diaria, que resulta de dividir la jornada semanal entre 6 días.",
    },
    {
      question: "¿Por qué el divisor cambia con la Ley 2101 de 2021?",
      answer:
        "Porque la ley reduce gradualmente la jornada máxima semanal. Al cambiar la jornada, cambia el divisor mensual y, por tanto, el valor de la hora. La calculadora lee la jornada vigente del repositorio de parámetros legales.",
    },
    {
      question: "¿Qué recargos incluye?",
      answer:
        "Trabajo nocturno, dominical o festivo, hora extra diurna y nocturna, y sus combinaciones dominicales diurna y nocturna. Todos los porcentajes provienen de parámetros verificados del periodo.",
    },
    {
      question: "¿El valor de la hora incluye el auxilio de transporte?",
      answer:
        "No. El auxilio de transporte no es salario ni hace parte de la base para calcular el valor de la hora. Ingresa únicamente el salario ordinario mensual.",
    },
    {
      question: "¿Sirve para liquidar una nómina completa?",
      answer:
        "Sirve como referencia del valor de cada hora y de los recargos. Para liquidar una nómina con horas extras, recargos y prestaciones, usa las calculadoras de horas extras y de recargos, que aplican las reglas de jornada y descanso.",
    },
  ],
  sources: [
    {
      label: "Ley 2101 de 2021",
      normativeRef:
        "Reducción gradual de la jornada máxima semanal de trabajo (de 48 a 42 horas) y su incidencia en el divisor de horas.",
    },
    {
      label: "Código Sustantivo del Trabajo",
      normativeRef:
        "Art. 133: jornal y sueldo; el sueldo se estipula por periodos mayores y se prorratea para obtener el valor de la hora.",
    },
    {
      label: "Parámetros legales del periodo",
      normativeRef:
        "Claves jornada-semanal-horas, recargo-nocturno, recargo-dominical-festivo, hora-extra-diurna, hora-extra-nocturna, hora-extra-dominical-diurna y hora-extra-dominical-nocturna verificadas en el repositorio de parámetros legales de CalculaCO.",
    },
  ],
  lastReviewedAt: "2026-12-03",
  related: ["horas-extras", "recargos-nocturnos", "recargos-dominicales-festivos", "salario-neto"],
};
