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
 * Recargos dominicales y festivos (Colombia).
 *
 * Reglas del motor:
 * - El trabajo en domingo o festivo se remunera con el recargo del parámetro
 *   `recargo-dominical-festivo` sobre la hora ordinaria. La Ley 2466 de 2025
 *   (art. 14, nuevo art. 179 CST) fija una implementación gradual: 80 % desde
 *   julio de 2025, 90 % desde julio de 2026 y 100 % desde julio de 2027.
 * - Si además es nocturno, los recargos se suman: dominical/festivo + nocturno
 *   (90 % + 35 % = 125 % en el periodo 2026-2027), porque el art. 168 CST
 *   reconoce el recargo nocturno por el solo hecho de trabajar de noche. La
 *   ventana nocturna es de 19:00 a 06:00 (Ley 2466 de 2025, art. 10).
 * - Valor de la hora ordinaria = salario mensual ÷ divisor, con
 *   divisor = (jornada semanal ÷ 6) × 30, tomado de `jornada-semanal-horas`.
 * - Redondeo HALF_UP al peso: cada concepto se redondea y el total suma los
 *   conceptos redondeados.
 *
 * Unidades de los parámetros: `jornada-semanal-horas` en horas semanales;
 * `recargo-dominical-festivo` y `recargo-nocturno` en porcentaje (90 = 90 %).
 */

const inputSchema = z.object({
  salarioMensual: z.coerce.number().finite().min(0).max(1_000_000_000_000),
  horasDominicalesDiurnas: z.coerce.number().finite().min(0).max(1000),
  horasDominicalesNocturnas: z.coerce.number().finite().min(0).max(1000),
});

type Input = z.infer<typeof inputSchema>;

const PARAM_REQUIREMENTS: ParamRequirement[] = [
  { key: "jornada-semanal-horas", label: "Jornada semanal ordinaria (horas)", required: true },
  {
    key: "recargo-dominical-festivo",
    label: "Recargo dominical/festivo (%)",
    required: true,
  },
  { key: "recargo-nocturno", label: "Recargo nocturno (%)", required: true },
];

function calculate(input: Input, context: CalcContext): CalcResult {
  const gate = gateParameters(PARAM_REQUIREMENTS, context);
  if (!gate.ok) {
    return blockedResult(
      [...gate.missing, ...gate.pending],
      "Los recargos dominicales y festivos necesitan parámetros legales verificados (jornada semanal, recargo dominical/festivo y recargo nocturno).",
    );
  }

  if (input.salarioMensual <= 0) {
    return {
      headline: [],
      breakdown: [],
      notes: [],
      warnings: [
        {
          message:
            "El salario mensual debe ser mayor que cero para valorar los recargos dominicales y festivos.",
          severity: "danger",
        },
      ],
    };
  }

  const jornada = context.valueOf("jornada-semanal-horas");
  const recargoDominical = context.valueOf("recargo-dominical-festivo");
  const recargoNocturno = context.valueOf("recargo-nocturno");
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
  const factorDiurno = 1 + recargoDominical / 100;
  const factorNocturno = 1 + (recargoDominical + recargoNocturno) / 100;

  const diurnas = input.horasDominicalesDiurnas;
  const nocturnas = input.horasDominicalesNocturnas;

  const valorDiurno = roundPeso(diurnas * valorHora * factorDiurno);
  const valorNocturno = roundPeso(nocturnas * valorHora * factorNocturno);
  const total = roundPeso(valorDiurno + valorNocturno);
  const totalHoras = diurnas + nocturnas;

  if (totalHoras === 0) {
    warnings.push({
      message:
        "No se ingresaron horas dominicales o festivas: el recargo a pagar es cero.",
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
    "El trabajo en domingo o festivo tiene el recargo del parámetro `recargo-dominical-festivo`: 90 % entre julio de 2026 y julio de 2027, y 100 % desde julio de 2027 (Ley 2466 de 2025, nuevo art. 179 del CST). Si la hora es además nocturna, los recargos se suman: 90 % + 35 % = 125 % en el periodo 2026-2027.",
    "Redondeo: el valor de la hora ordinaria se conserva con precisión completa; el valor diurno y el nocturno se redondean HALF_UP al peso y el total suma ambos conceptos redondeados.",
    "No incluye horas extras dominicales/festivas: esas tasas combinadas dependen de parámetros legales que aún no están verificados y se liquidan en la calculadora de horas extras, que se bloquea mientras falten. Tampoco incluye el descanso remunerado del domingo.",
    "No se consultan festivos: la herramienta recibe directamente las horas trabajadas en domingo o festivo. El calendario de festivos no se recalcula aquí.",
  );

  return {
    headline: [
      {
        label: "Total recargos dominicales/festivos",
        value: total,
        format: "currency",
        emphasis: "primary",
      },
      {
        label: "Valor hora dominical/festiva diurna",
        value: Number((valorHora * factorDiurno).toFixed(2)),
        format: "currency",
        hint: `${formatPercentValue(recargoDominical)} de recargo.`,
      },
      {
        label: "Valor hora dominical/festiva nocturna",
        value: Number((valorHora * factorNocturno).toFixed(2)),
        format: "currency",
        hint: `${formatPercentValue(recargoDominical + recargoNocturno)} de recargo combinado.`,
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
        label: `Horas dominicales/festivas diurnas (${formatNumber(diurnas, 2)} h, ${formatPercentValue(recargoDominical)})`,
        value: valorDiurno,
        format: "currency",
        note: `${formatNumber(diurnas, 2)} × ${formatCop(valorHora)} × ${formatNumber(factorDiurno, 4)}.`,
      },
      {
        label: `Horas dominicales/festivas nocturnas (${formatNumber(nocturnas, 2)} h, ${formatPercentValue(recargoDominical + recargoNocturno)})`,
        value: valorNocturno,
        format: "currency",
        note: `${formatNumber(nocturnas, 2)} × ${formatCop(valorHora)} × ${formatNumber(factorNocturno, 4)} (recargos sumados).`,
      },
      {
        label: "Total recargos",
        value: total,
        format: "currency",
        total: true,
      },
    ],
    notes,
    warnings,
    summary: `Recargos dominicales/festivos: ${formatNumber(diurnas, 2)} h diurnas + ${formatNumber(nocturnas, 2)} h nocturnas · total ${formatCop(total)}.`,
  };
}

export const recargosDominicalesFestivosCalculator: CalculatorDefinition<Input> = {
  slug: "recargos-dominicales-festivos",
  category: "laboral",
  name: "Calculadora de recargos dominicales y festivos",
  shortDescription:
    "Calcula el recargo por trabajar domingos o festivos, incluida la combinación con la hora nocturna.",
  intro:
    "Calcula el recargo que se paga por trabajar en domingo o en día festivo en Colombia. El porcentaje lo fija la ley y se aplica sobre el valor de la hora ordinaria: la Ley 2466 de 2025 establece una implementación gradual (80 % desde julio de 2025, 90 % desde julio de 2026 y 100 % desde julio de 2027). Si las horas son además nocturnas, el recargo dominical se suma al recargo nocturno del 35 %. La herramienta usa el porcentaje y la jornada de los parámetros legales verificados y documenta cada valor aplicado.",
  heading: "Calculadora de recargos dominicales y festivos en Colombia",
  icon: "CalendarDays",
  engineKey: "sunday-holiday-surcharge",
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
      name: "horasDominicalesDiurnas",
      label: "Horas dominicales/festivas diurnas",
      type: "number",
      min: 0,
      max: 1000,
      defaultValue: 8,
      help: "Horas trabajadas en domingo o festivo entre las 6:00 a. m. y las 7:00 p. m.",
    },
    {
      name: "horasDominicalesNocturnas",
      label: "Horas dominicales/festivas nocturnas",
      type: "number",
      min: 0,
      max: 1000,
      defaultValue: 0,
      help: "Horas trabajadas en domingo o festivo entre las 7:00 p. m. y las 6:00 a. m.",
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
        "Con jornada de 42 horas el divisor es 210; con 48 horas es 240. Se toma del parámetro legal vigente.",
    },
    {
      title: "Recargo dominical/festivo diurno",
      expression: "total_diurno = horas × valor_hora × (1 + recargo_dominical ÷ 100)",
      explanation:
        "El porcentaje sale del parámetro `recargo-dominical-festivo`: 90 % entre julio de 2026 y julio de 2027, y 100 % desde julio de 2027, según la implementación gradual de la Ley 2466 de 2025 (nuevo art. 179 del CST).",
    },
    {
      title: "Recargo dominical/festivo nocturno",
      expression:
        "total_nocturno = horas × valor_hora × (1 + (recargo_dominical + recargo_nocturno) ÷ 100)",
      explanation:
        "Los recargos se suman porque responden a causas distintas: con los valores del periodo 2026-2027, 90 % dominical + 35 % nocturno = 125 %. El trabajo nocturno conserva su recargo del 35 % (art. 168 CST).",
    },
  ],
  examples: [
    {
      title: "Ocho horas diurnas y dos nocturnas en domingo",
      inputs: {
        salarioMensual: 2_100_000,
        horasDominicalesDiurnas: 8,
        horasDominicalesNocturnas: 2,
      },
      result: "Total: 197.000",
      explanation:
        "Con jornada de 42 horas la hora ordinaria vale 10.000 y el recargo dominical vigente en 2026 es del 90 %. Diurnas: 8 × 10.000 × 1,90 = 152.000. Nocturnas: 2 × 10.000 × 2,25 = 45.000. Total: 197.000.",
    },
    {
      title: "Una hora diurna y una nocturna en festivo",
      inputs: {
        salarioMensual: 2_100_000,
        horasDominicalesDiurnas: 1,
        horasDominicalesNocturnas: 1,
      },
      result: "Total: 41.500",
      explanation:
        "10.000 × 1,90 + 10.000 × 2,25 = 19.000 + 22.500 = 41.500.",
    },
  ],
  faqs: [
    {
      question: "¿Cuál es el recargo por trabajar en domingo o festivo?",
      answer:
        "El que fije el parámetro legal vigente. La Ley 2466 de 2025 modificó el art. 179 del Código Sustantivo del Trabajo y estableció una implementación gradual: 80 % desde julio de 2025, 90 % entre julio de 2026 y julio de 2027, y 100 % desde julio de 2027. Si además la hora es nocturna, se suma el recargo nocturno del 35 %.",
    },
    {
      question: "¿Cómo se combinan el recargo dominical y el nocturno?",
      answer:
        "Los recargos se suman porque responden a causas distintas: trabajar en domingo o festivo y trabajar de noche. Con los valores del periodo 2026-2027, la hora dominical/festiva nocturna se paga al 225 % de la hora ordinaria (90 % dominical + 35 % nocturno de recargo).",
    },
    {
      question: "¿Esto incluye las horas extras dominicales?",
      answer:
        "No. Las horas extras dominicales/festivas tienen tasas combinadas propias que dependen de parámetros legales aún pendientes de verificación. La calculadora de horas extras las liquida por separado y se bloquea si el parámetro correspondiente no está verificado.",
    },
    {
      question: "¿La herramienta determina si un día es festivo?",
      answer:
        "No. La calculadora recibe directamente las horas trabajadas en domingo o festivo; no recalcula el calendario de festivos colombianos. Debes indicar las horas que efectivamente corresponden a domingo o festivo.",
    },
    {
      question: "¿El recargo dominical se incluye en la base de prestaciones?",
      answer:
        "Sí, el recargo es salario y se incluye en la base de prestaciones y aportes. Esta calculadora solo valora el recargo; para liquidar prestaciones usa el salario promedio correspondiente.",
    },
  ],
  sources: [
    {
      label: "Código Sustantivo del Trabajo",
      normativeRef:
        "Art. 179 (texto modificado por la Ley 2466 de 2025, art. 14): recargo por trabajo en domingo o festivo, con implementación gradual del 80 % (2025), 90 % (2026-2027) y 100 % (desde 2027).",
    },
    {
      label: "Código Sustantivo del Trabajo",
      normativeRef:
        "Art. 168 num. 1 (modificado por la Ley 50 de 1990, art. 24): recargo nocturno del 35 %.",
    },
    {
      label: "Ley 2466 de 2025",
      normativeRef:
        "Art. 10: jornada nocturna de 19:00 a 06:00 (modifica el art. 160 del CST); art. 14: nuevo régimen del art. 179 del CST.",
    },
    {
      label: "Ley 2101 de 2021",
      normativeRef:
        "Reduce la jornada máxima semanal de 48 a 42 horas y con ello el divisor de la hora ordinaria.",
    },
  ],
  lastReviewedAt: "2026-12-03",
  related: [
    "horas-extras",
    "recargos-nocturnos",
    "valor-hora-laboral",
    "liquidacion-laboral",
  ],
};
