import { z } from "zod";

import {
  compareCivil,
  diffDays,
  diffMonthsAndDays,
  isoToCivil,
  type CivilDate,
} from "@/lib/dates";
import { formatNumber } from "@/lib/format";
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
 * Vacaciones (Colombia).
 *
 * Reglas del motor:
 * - 15 días hábiles de descanso remunerado por año de servicio (art. 186 CST),
 *   proporcional a los días trabajados, con año comercial de 360 días.
 * - Valor en dinero: salario × días ÷ 720 con los 15 días estatutarios, es
 *   decir, medio salario mensual por año completo.
 * - La base NO incluye auxilio de transporte ni pagos no salariales.
 * - La compensación en dinero solo procede al terminar el contrato (art. 189
 *   CST); el motor calcula el valor causado, no autoriza compensaciones.
 * - Redondeo HALF_UP al peso.
 *
 * Unidades de los parámetros: monetarios en pesos COP; `vacaciones-dias` en días
 * hábiles de descanso por año.
 */

const dateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Usa el formato AAAA-MM-DD");

const inputSchema = z.object({
  salarioMensual: z.coerce.number().finite().min(0).max(1_000_000_000_000),
  fechaIngreso: dateString,
  fechaRetiro: dateString,
});

type Input = z.infer<typeof inputSchema>;

const PARAM_REQUIREMENTS: ParamRequirement[] = [
  { key: "vacaciones-dias", label: "Días de vacaciones por año", required: true },
];

/** Días liquidables con año comercial de 360 días (meses de 30). */
function commercialDays(from: CivilDate, to: CivilDate): number {
  if (compareCivil(to, from) <= 0) return 0;
  const { months, days } = diffMonthsAndDays(from, to);
  return months * 30 + Math.min(days, 30);
}

function calculate(input: Input, context: CalcContext): CalcResult {
  const gate = gateParameters(PARAM_REQUIREMENTS, context);
  if (!gate.ok) {
    return blockedResult(
      [...gate.missing, ...gate.pending],
      "Las vacaciones necesitan el parámetro legal de días de vacaciones por año verificado.",
    );
  }

  if (input.salarioMensual <= 0) {
    return {
      headline: [],
      breakdown: [],
      notes: [],
      warnings: [
        {
          message: "El salario mensual debe ser mayor que cero para liquidar vacaciones.",
          severity: "danger",
        },
      ],
    };
  }

  const ingreso = isoToCivil(input.fechaIngreso);
  const retiro = isoToCivil(input.fechaRetiro);
  if (compareCivil(retiro, ingreso) <= 0) {
    return {
      headline: [],
      breakdown: [],
      notes: [],
      warnings: [
        {
          message:
            "La fecha de retiro debe ser posterior a la fecha de ingreso para liquidar vacaciones.",
          severity: "danger",
        },
      ],
    };
  }

  const notes: string[] = [];
  const warnings: CalcResult["warnings"] = [];
  const vacacionesDias = context.valueOf("vacaciones-dias");

  const diasCalendario = diffDays(ingreso, retiro);
  const diasServicio = commercialDays(ingreso, retiro);

  if (diasServicio === 0) {
    warnings.push({
      message:
        "El periodo liquidado es de cero días: no hay vacaciones causadas.",
      severity: "info",
    });
  }

  const diasVacacionesCausados = (vacacionesDias * diasServicio) / 360;
  const vacaciones = roundPeso(
    (input.salarioMensual * vacacionesDias * diasServicio) / 10_800,
  );

  notes.push(
    "Redondeo: el valor se calcula con precisión completa y se redondea HALF_UP al peso.",
    "Días de servicio: año comercial de 360 días (meses de 30). Un año completo genera 15 días hábiles de vacaciones, equivalentes a medio salario mensual; los días calendario se muestran como referencia.",
    "Base: el valor se calcula únicamente sobre el salario. No se incluyen auxilio de transporte, bonificaciones ni pagos no salariales.",
    "Compensación en dinero: solo procede al terminar el contrato (art. 189 CST). Durante la relación laboral las vacaciones se disfrutan y no se compensan, salvo las excepciones legales.",
    "Salario variable: si el salario cambió, usa el promedio devengado en el último año; el motor no reconstruye promedios.",
    "El resultado no incluye la prima de vacaciones ni beneficios extralegales, que dependen de la política del empleador.",
  );

  return {
    headline: [
      {
        label: "Vacaciones causadas en dinero",
        value: vacaciones,
        format: "currency",
        emphasis: "primary",
      },
      {
        label: "Días hábiles de vacaciones causados",
        value: Number(diasVacacionesCausados.toFixed(2)),
        format: "days",
      },
      { label: "Salario base", value: input.salarioMensual, format: "currency" },
    ],
    breakdown: [
      {
        label: "Días de servicio liquidables",
        value: diasServicio,
        format: "days",
        note: `Días calendario entre las fechas: ${diasCalendario}.`,
      },
      { label: "Salario mensual", value: input.salarioMensual, format: "currency" },
      {
        label: "Días hábiles de vacaciones causados",
        value: Number(diasVacacionesCausados.toFixed(4)),
        format: "days",
        note: `${formatNumber(vacacionesDias, 0)} días anuales × ${formatNumber(diasServicio, 0)} ÷ 360.`,
      },
      {
        label: "Valor de las vacaciones",
        value: vacaciones,
        format: "currency",
        total: true,
      },
    ],
    notes,
    warnings,
    summary: `Vacaciones por ${formatNumber(diasServicio, 0)} día(s): ${formatCop(input.salarioMensual)} × ${formatNumber(vacacionesDias, 0)} × ${formatNumber(diasServicio, 0)} ÷ 10.800 = ${formatCop(vacaciones)}.`,
  };
}

export const vacacionesCalculator: CalculatorDefinition<Input> = {
  slug: "vacaciones",
  category: "laboral",
  name: "Calculadora de vacaciones",
  shortDescription:
    "Calcula las vacaciones causadas y su valor en dinero: 15 días hábiles por año.",
  intro:
    "Calcula las vacaciones causadas durante un periodo de trabajo y su equivalente en dinero. En Colombia corresponden a 15 días hábiles de descanso remunerado por año (art. 186 CST), proporcionales al tiempo laborado, y equivalen a medio salario mensual por año completo. La compensación en dinero solo procede al terminar el contrato, según el art. 189 del Código Sustantivo del Trabajo.",
  heading: "Calculadora de vacaciones en Colombia",
  icon: "Plane",
  engineKey: "vacation",
  fields: [
    {
      name: "salarioMensual",
      label: "Salario mensual",
      type: "currency",
      required: true,
      defaultValue: 2_000_000,
      placeholder: "2.000.000",
      help: "Salario base mensual sin auxilio de transporte ni pagos no salariales.",
    },
    {
      name: "fechaIngreso",
      label: "Fecha de ingreso",
      type: "date",
      required: true,
      help: "Inicio del periodo que vas a liquidar.",
    },
    {
      name: "fechaRetiro",
      label: "Fecha de corte o retiro",
      type: "date",
      required: true,
      help: "Fin del periodo. El día de corte no se cuenta como día de servicio.",
    },
  ],
  schema: inputSchema,
  params: PARAM_REQUIREMENTS,
  calculate,
  formulas: [
    {
      title: "Valor de las vacaciones proporcionales",
      expression: "vacaciones = salario × días_vacaciones × días_servicio ÷ 10.800",
      explanation:
        "Con 15 días anuales equivale a salario × días ÷ 720: un año completo genera medio salario mensual.",
    },
    {
      title: "Días hábiles causados",
      expression: "días_hábiles = días_vacaciones × días_servicio ÷ 360",
      explanation:
        "Un año de servicio causa 15 días hábiles; seis meses causan 7,5 días hábiles.",
    },
  ],
  examples: [
    {
      title: "Año completo de servicio",
      inputs: {
        salarioMensual: 2_000_000,
        fechaIngreso: "2026-01-01",
        fechaRetiro: "2026-12-31",
      },
      result: "Vacaciones: 1.000.000 (15 días hábiles)",
      explanation:
        "2.000.000 × 15 × 360 ÷ 10.800 = 1.000.000, equivalente a medio salario mensual.",
    },
    {
      title: "Tres meses de servicio",
      inputs: {
        salarioMensual: 2_000_000,
        fechaIngreso: "2026-01-01",
        fechaRetiro: "2026-04-01",
      },
      result: "Vacaciones: 250.000 (3,75 días hábiles)",
      explanation:
        "90 días de servicio causan 3,75 días hábiles: 2.000.000 × 90 ÷ 720 = 250.000.",
    },
    {
      title: "Un día de servicio",
      inputs: {
        salarioMensual: 2_000_000,
        fechaIngreso: "2026-01-01",
        fechaRetiro: "2026-01-02",
      },
      result: "Vacaciones: 2.778",
      explanation:
        "2.000.000 ÷ 720 = 2.777,78; redondeado HALF_UP al peso da 2.778.",
    },
  ],
  faqs: [
    {
      question: "¿Cuántos días de vacaciones corresponden por año?",
      answer:
        "Quince (15) días hábiles de descanso remunerado por cada año de servicio, según el art. 186 del Código Sustantivo del Trabajo, proporcionales por fracción de año.",
    },
    {
      question: "¿Las vacaciones se pueden pagar en dinero?",
      answer:
        "Solo al terminar el contrato de trabajo (art. 189 CST). Durante la relación laboral las vacaciones deben disfrutarse; la compensación en dinero no es la regla general. Esta herramienta calcula el valor causado para la liquidación final.",
    },
    {
      question: "¿El auxilio de transporte se incluye en las vacaciones?",
      answer:
        "No. La base de las vacaciones es el salario, sin auxilio de transporte ni otros pagos no salariales.",
    },
    {
      question: "¿Por qué el año completo equivale a medio salario?",
      answer:
        "Porque 15 días de descanso remunerado se pagan como 15 días de salario, y el año comercial de prestaciones tiene 360 días. Quince días sobre 360 equivalen a medio mes de salario.",
    },
    {
      question: "¿Qué pasa si mi salario es variable?",
      answer:
        "Debes ingresar el promedio del salario devengado en el último año de servicio. El motor no reconstruye promedios ni incluye comisiones u horas extras automáticamente.",
    },
  ],
  sources: [
    {
      label: "Código Sustantivo del Trabajo",
      normativeRef:
        "Arts. 186 (15 días hábiles de vacaciones por año), 187 y 189 (compensación en dinero solo al terminar el contrato).",
    },
    {
      label: "Código Sustantivo del Trabajo",
      normativeRef: "Art. 192: remuneración de las vacaciones.",
    },
  ],
  lastReviewedAt: "2026-12-03",
  related: [
    "liquidacion-laboral",
    "cesantias",
    "prima-de-servicios",
    "intereses-de-cesantias",
  ],
};
