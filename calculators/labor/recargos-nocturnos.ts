import { z } from "zod";

import { formatNumber, formatPercentValue } from "@/lib/format";
import { formatCop, roundPeso } from "@/lib/money";

import {
  blockedResult,
  gateParameters,
  type CalcContext,
  type CalcResult,
  type CalculatorDefinition,
  type ParamRequirement,
} from "../types";

/**
 * Recargo nocturno (Colombia).
 *
 * Reglas del motor:
 * - El trabajo nocturno se remunera con un recargo sobre el valor de la hora
 *   ordinaria por el solo hecho de ser nocturno (art. 168 num. 1 del CST,
 *   modificado por la Ley 50 de 1990, art. 24). La ventana nocturna es de
 *   19:00 a 06:00 desde el 25 de diciembre de 2025 (Ley 2466 de 2025, art. 10);
 *   antes comenzaba a las 21:00.
 * - Valor de la hora ordinaria = salario mensual ÷ divisor, con
 *   divisor = (jornada semanal ÷ 6) × 30, tomado del parámetro
 *   `jornada-semanal-horas`.
 * - El recargo (35 % por defecto legal) sale del parámetro `recargo-nocturno`.
 * - Redondeo HALF_UP al peso en el total.
 *
 * Unidades de los parámetros: `jornada-semanal-horas` en horas semanales;
 * `recargo-nocturno` en porcentaje (35 = 35 %).
 */

const inputSchema = z.object({
  salarioMensual: z.coerce.number().finite().min(0).max(1_000_000_000_000),
  horasNocturnas: z.coerce.number().finite().min(0).max(1000),
});

type Input = z.infer<typeof inputSchema>;

const PARAM_REQUIREMENTS: ParamRequirement[] = [
  { key: "jornada-semanal-horas", label: "Jornada semanal ordinaria (horas)", required: true },
  { key: "recargo-nocturno", label: "Recargo nocturno (%)", required: true },
];

function calculate(input: Input, context: CalcContext): CalcResult {
  const gate = gateParameters(PARAM_REQUIREMENTS, context);
  if (!gate.ok) {
    return blockedResult(
      [...gate.missing, ...gate.pending],
      "El recargo nocturno necesita parámetros legales verificados (jornada semanal y porcentaje del recargo nocturno).",
    );
  }

  if (input.salarioMensual <= 0) {
    return {
      headline: [],
      breakdown: [],
      notes: [],
      warnings: [
        {
          message: "El salario mensual debe ser mayor que cero para valorar el recargo nocturno.",
          severity: "danger",
        },
      ],
    };
  }

  const jornada = context.valueOf("jornada-semanal-horas");
  const recargo = context.valueOf("recargo-nocturno");
  const divisor = (jornada / 6) * 30;
  if (!Number.isFinite(divisor) || divisor <= 0) {
    return {
      headline: [],
      breakdown: [],
      notes: [],
      warnings: [
        {
          message:
            "La jornada semanal configurada no permite calcular un divisor válido: revisa el parámetro legal de jornada.",
          severity: "danger",
        },
      ],
    };
  }

  const notes: string[] = [];
  const warnings: CalcResult["warnings"] = [];

  const valorHora = input.salarioMensual / divisor;
  const factor = 1 + recargo / 100;
  const horas = input.horasNocturnas;
  const total = roundPeso(horas * valorHora * factor);

  if (horas === 0) {
    warnings.push({
      message: "No se ingresaron horas nocturnas: el recargo a pagar es cero.",
      severity: "info",
    });
  }

  if (jornada > 48) {
    warnings.push({
      message:
        "La jornada semanal configurada supera el máximo legal de 48 horas (art. 161 CST).",
      severity: "warning",
    });
  }

  notes.push(
    `Divisor adoptado: (${formatNumber(jornada, 2)} horas semanales ÷ 6) × 30 = ${formatNumber(divisor, 2)} horas mensuales.`,
    "El recargo nocturno se paga por el solo hecho de trabajar en jornada nocturna, sin que la hora sea extra (art. 168 num. 1 del CST, modificado por la Ley 50 de 1990, art. 24).",
    "Redondeo: el valor de la hora ordinaria se conserva con precisión completa y el total se redondea HALF_UP al peso.",
    "No incluye horas extras nocturnas (que se liquidan con recargo del 75 % sobre la hora ordinaria) ni dominicales o festivos, que tienen recargos adicionales.",
    "La jornada nocturna comprende de 19:00 a 06:00 desde el 25 de diciembre de 2025 (Ley 2466 de 2025, art. 10); antes empezaba a las 21:00.",
  );

  return {
    headline: [
      {
        label: "Total recargo nocturno",
        value: total,
        format: "currency",
        emphasis: "primary",
      },
      {
        label: "Valor hora nocturna",
        value: Number((valorHora * factor).toFixed(2)),
        format: "currency",
        hint: `${formatPercentValue(recargo)} de recargo sobre la hora ordinaria.`,
      },
      {
        label: "Horas nocturnas",
        value: Number(horas.toFixed(2)),
        format: "number",
      },
    ],
    breakdown: [
      { label: "Salario mensual", value: input.salarioMensual, format: "currency" },
      {
        label: "Divisor mensual",
        value: Number(divisor.toFixed(2)),
        format: "number",
        note: `(${formatNumber(jornada, 2)} ÷ 6) × 30.`,
      },
      {
        label: "Valor hora ordinaria",
        value: Number(valorHora.toFixed(2)),
        format: "currency",
      },
      {
        label: `Recargo nocturno (${formatPercentValue(recargo)})`,
        value: Number((valorHora * (recargo / 100)).toFixed(2)),
        format: "currency",
        note: "Valor del recargo por cada hora nocturna.",
      },
      {
        label: `Total por ${formatNumber(horas, 2)} hora(s) nocturna(s)`,
        value: total,
        format: "currency",
        total: true,
      },
    ],
    notes,
    warnings,
    summary: `Recargo nocturno: ${formatNumber(horas, 2)} h × ${formatCop(valorHora)} × ${formatNumber(factor, 4)} = ${formatCop(total)}.`,
  };
}

export const recargosNocturnosCalculator: CalculatorDefinition<Input> = {
  slug: "recargos-nocturnos",
  category: "laboral",
  name: "Calculadora de recargos nocturnos",
  shortDescription:
    "Calcula el recargo por horas nocturnas: 35 % sobre el valor de la hora ordinaria.",
  intro:
    "Calcula el recargo que se paga por trabajar en jornada nocturna (de 7:00 p. m. a 6:00 a. m.) en Colombia. El recargo es del 35 % sobre el valor de la hora ordinaria por el solo hecho de ser nocturno, sin que la hora sea extra. La herramienta obtiene el valor de la hora con el divisor de nómina vigente y documenta el porcentaje y la jornada usados.",
  heading: "Calculadora de recargos nocturnos en Colombia",
  icon: "Moon",
  engineKey: "night-surcharge",
  fields: [
    {
      name: "salarioMensual",
      label: "Salario mensual",
      type: "currency",
      required: true,
      defaultValue: 2_100_000,
      placeholder: "2.100.000",
      help: "Salario mensual ordinario, sin auxilio de transporte.",
    },
    {
      name: "horasNocturnas",
      label: "Horas nocturnas trabajadas",
      type: "number",
      min: 0,
      max: 1000,
      defaultValue: 4,
      help: "Horas trabajadas entre las 7:00 p. m. y las 6:00 a. m. que no sean extras.",
    },
  ],
  schema: inputSchema,
  params: PARAM_REQUIREMENTS,
  calculate,
  formulas: [
    {
      title: "Valor de la hora ordinaria",
      expression: "valor_hora = salario_mensual ÷ ((jornada_semanal ÷ 6) × 30)",
      explanation:
        "Con jornada de 42 horas el divisor es 210; con 48 horas es 240. El valor sale del parámetro legal vigente.",
    },
    {
      title: "Recargo nocturno",
      expression: "total = horas_nocturnas × valor_hora × (1 + recargo_nocturno ÷ 100)",
      explanation:
        "El recargo legal es del 35 % sobre la hora ordinaria y se paga por el solo hecho de trabajar en jornada nocturna (art. 168 CST).",
    },
  ],
  examples: [
    {
      title: "Cuatro horas nocturnas con salario de 2.100.000",
      inputs: { salarioMensual: 2_100_000, horasNocturnas: 4 },
      result: "Total: 54.000",
      explanation:
        "Con jornada de 42 horas el divisor es 210 y la hora ordinaria vale 10.000. Cuatro horas al 135 %: 4 × 10.000 × 1,35 = 54.000.",
    },
    {
      title: "Ocho horas nocturnas con salario de 2.100.000",
      inputs: { salarioMensual: 2_100_000, horasNocturnas: 8 },
      result: "Total: 108.000",
      explanation:
        "8 × 10.000 × 1,35 = 108.000. El recargo nocturno no requiere que la hora sea extra.",
    },
  ],
  faqs: [
    {
      question: "¿Qué es el recargo nocturno?",
      answer:
        "Es el sobrepago del 35 % que recibe el trabajador por laborar en jornada nocturna, es decir, entre las 19:00 y las 06:00 desde el 25 de diciembre de 2025 (Ley 2466 de 2025, art. 10). Se paga por el solo hecho de ser nocturno, aunque no se supere la jornada ordinaria (art. 168 num. 1 del CST, modificado por la Ley 50 de 1990, art. 24).",
    },
    {
      question: "¿El recargo nocturno es lo mismo que una hora extra nocturna?",
      answer:
        "No. La hora extra nocturna tiene un recargo del 75 % porque suma la condición de extra y la de nocturna. El recargo nocturno del 35 % aplica a horas ordinarias trabajadas de noche; esta calculadora liquida solo ese recargo.",
    },
    {
      question: "¿Cómo se calcula el valor de la hora ordinaria?",
      answer:
        "Se divide el salario mensual entre el divisor de nómina, que es (jornada semanal ÷ 6) × 30. Con la jornada de 42 horas de 2026 el divisor es 210; con la jornada anterior de 48 horas era 240.",
    },
    {
      question: "¿El recargo nocturno aplica en domingos y festivos?",
      answer:
        "Sí, y se suma al recargo dominical/festivo. Para ese caso usa la calculadora de recargos dominicales y festivos, que combina ambos porcentajes.",
    },
    {
      question: "¿El recargo nocturno se incluye en la base de prestaciones?",
      answer:
        "El recargo nocturno es salario y, por tanto, se incluye en la base de prestaciones sociales y aportes. Esta calculadora solo valora el recargo; para la liquidación de prestaciones debes usar el salario promedio correspondiente.",
    },
  ],
  sources: [
    {
      label: "Código Sustantivo del Trabajo",
      normativeRef:
        "Art. 168 num. 1 (modificado por la Ley 50 de 1990, art. 24): recargo nocturno del 35 % sobre el trabajo diurno.",
    },
    {
      label: "Ley 2466 de 2025",
      normativeRef:
        "Art. 10: jornada nocturna de 19:00 a 06:00, vigente desde el 25 de diciembre de 2025 (modifica el art. 160 del CST).",
    },
    {
      label: "Ley 2101 de 2021",
      normativeRef:
        "Reduce la jornada máxima semanal de 48 a 42 horas y, con ello, el divisor usado para valorar la hora ordinaria.",
    },
  ],
  lastReviewedAt: "2026-12-03",
  related: [
    "horas-extras",
    "recargos-dominicales-festivos",
    "valor-hora-laboral",
    "liquidacion-laboral",
  ],
};
