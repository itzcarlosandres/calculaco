import { z } from "zod";

import { formatPercentValue } from "@/lib/format";
import { formatCop, roundPeso } from "@/lib/money";

import {
  type CalcContext,
  type CalcResult,
  type CalculatorDefinition,
  type ParamRequirement,
} from "../types";
import {
  blockedForParams,
  blockedIfMissing,
  MAX_DISABILITY_DAYS,
  PAYROLL_MONTH_DAYS,
  proportionalAmount,
} from "./b-shared";

/**
 * Calculadora de incapacidades (Colombia).
 *
 * Código Sustantivo del Trabajo, art. 227: en la incapacidad por enfermedad no
 * profesional el trabajador tiene derecho a un auxilio hasta por 180 días: las
 * dos terceras partes del salario durante los primeros 90 días y la mitad por el
 * tiempo restante. Los porcentajes exactos se leen de los parámetros
 * `incapacidad-porcentaje-1-90` e `incapacidad-porcentaje-91-180`.
 *
 * En accidente de trabajo o enfermedad laboral la incapacidad se reconoce al
 * 100 % y está a cargo de la ARL (Decreto 1295 de 1994; Ley 100 de 1993, art.
 * 206).
 *
 * Límites documentados: no se separa el pago de los dos primeros días a cargo
 * del empleador, y no se calculan prestaciones posteriores al día 180. El tope
 * de 180 días se valida en el esquema para no estimar escenarios no soportados.
 */

const TIPOS = ["enfermedad-general", "accidente-laboral"] as const;

const PARAMS: ParamRequirement[] = [
  {
    key: "incapacidad-porcentaje-1-90",
    label: "Porcentaje del salario para los días 1 a 90 de incapacidad por enfermedad general",
    required: false,
  },
  {
    key: "incapacidad-porcentaje-91-180",
    label: "Porcentaje del salario para los días 91 a 180 de incapacidad por enfermedad general",
    required: false,
  },
];

const inputSchema = z.object({
  salarioMensual: z.coerce.number().finite().min(1).max(1_000_000_000_000),
  diasIncapacidad: z.coerce.number().finite().int().min(1).max(MAX_DISABILITY_DAYS),
  tipo: z.enum(TIPOS),
});

type Input = z.infer<typeof inputSchema>;

function calculate(input: Input, context: CalcContext): CalcResult {
  const warnings: CalcResult["warnings"] = [];
  const notes: string[] = [];

  const salarioDiario = roundPeso(input.salarioMensual / PAYROLL_MONTH_DAYS);
  const dias = input.diasIncapacidad;

  if (input.tipo === "accidente-laboral") {
    const total = proportionalAmount(input.salarioMensual, 100, dias);

    notes.push(
      "En accidente de trabajo o enfermedad laboral la incapacidad temporal se reconoce al 100 % del salario base y está a cargo de la ARL (Decreto 1295 de 1994; Ley 100 de 1993, art. 206).",
    );
    notes.push(
      "Redondeo: el valor se calcula con aritmética decimal como salario × días ÷ 30 y se redondea al peso con HALF_UP.",
    );

    return {
      headline: [
        {
          label: "Subsidio de incapacidad",
          value: total,
          format: "currency",
          emphasis: "primary",
          hint: "100 % del salario, a cargo de la ARL",
        },
        {
          label: "Valor diario",
          value: salarioDiario,
          format: "currency",
          emphasis: "neutral",
        },
      ],
      breakdown: [
        { label: "Salario mensual", value: input.salarioMensual, format: "currency" },
        { label: "Salario diario", value: salarioDiario, format: "currency" },
        { label: "Días de incapacidad", value: dias, format: "days" },
        { label: "Porcentaje aplicado", value: 100, format: "percent" },
        { label: "Subsidio total", value: total, format: "currency", total: true },
      ],
      notes,
      warnings,
      summary: `${dias} días de incapacidad por accidente laboral × 100 % del salario = ${formatCop(total)}.`,
    };
  }

  const bloqueo = blockedIfMissing(context, PARAMS);
  if (bloqueo) return bloqueo;

  const pctPrimero = context.get("incapacidad-porcentaje-1-90");
  const pctSegundo = context.get("incapacidad-porcentaje-91-180");

  if (pctPrimero.status !== "ok" || pctPrimero.value === null) {
    return blockedForParams(context, ["incapacidad-porcentaje-1-90"]);
  }
  if (pctSegundo.status !== "ok" || pctSegundo.value === null) {
    return blockedForParams(context, ["incapacidad-porcentaje-91-180"]);
  }

  const primerTramoDias = Math.min(dias, 90);
  const segundoTramoDias = Math.max(0, dias - 90);

  const primerTramo = proportionalAmount(
    input.salarioMensual,
    pctPrimero.value,
    primerTramoDias,
  );
  const segundoTramo = proportionalAmount(
    input.salarioMensual,
    pctSegundo.value,
    segundoTramoDias,
  );
  const total = roundPeso(primerTramo + segundoTramo);

  if (segundoTramoDias > 0) {
    warnings.push({
      message: `La incapacidad incluye ${segundoTramoDias} días del segundo tramo (día 91 al 180), reconocidos al ${formatPercentValue(pctSegundo.value)} del salario (CST art. 227).`,
      severity: "info",
    });
  }

  if (dias === MAX_DISABILITY_DAYS) {
    warnings.push({
      message:
        "El auxilio por enfermedad general se reconoce hasta por 180 días. A partir de ese momento se evalúan otras prestaciones (invalidez o pensión) según el caso.",
      severity: "info",
    });
  }

  notes.push(
    "El auxilio por enfermedad no profesional se reconoce hasta por 180 días: dos terceras partes del salario durante los primeros 90 días y la mitad por el tiempo restante (CST art. 227). Los porcentajes exactos provienen de los parámetros legales verificados del periodo.",
  );
  notes.push(
    "Los dos primeros días de la incapacidad por enfermedad general tienen un tratamiento especial a cargo del empleador que esta herramienta no separa: el resultado muestra el valor del auxilio con los porcentajes legales del tramo.",
  );
  notes.push(
    "El salario base es el devengado mensualmente y no incluye el auxilio de transporte. Redondeo: cada tramo se calcula con aritmética decimal y se redondea al peso con HALF_UP antes de sumarlo.",
  );

  return {
    headline: [
      {
        label: "Subsidio de incapacidad",
        value: total,
        format: "currency",
        emphasis: "primary",
        hint: `${dias} días reconocidos`,
      },
      {
        label: "Valor diario",
        value: dias > 0 ? roundPeso(total / dias) : 0,
        format: "currency",
        emphasis: "neutral",
      },
    ],
    breakdown: [
      { label: "Salario mensual", value: input.salarioMensual, format: "currency" },
      { label: "Salario diario", value: salarioDiario, format: "currency" },
      { label: "Días de incapacidad", value: dias, format: "days" },
      {
        label: "Primer tramo (días 1 a 90)",
        value: primerTramo,
        format: "currency",
        indent: true,
        note: `${primerTramoDias} días al ${formatPercentValue(pctPrimero.value)}`,
      },
      {
        label: "Segundo tramo (días 91 a 180)",
        value: segundoTramo,
        format: "currency",
        indent: true,
        note: `${segundoTramoDias} días al ${formatPercentValue(pctSegundo.value)}`,
      },
      { label: "Subsidio total", value: total, format: "currency", total: true },
    ],
    notes,
    warnings,
    summary: `Enfermedad general: ${dias} días = ${formatCop(primerTramo)} (primer tramo) + ${formatCop(segundoTramo)} (segundo tramo) = ${formatCop(total)}.`,
  };
}

export const disabilityLeaveCalculator: CalculatorDefinition<Input> = {
  slug: "incapacidades",
  category: "laboral",
  name: "Calculadora de incapacidades",
  shortDescription:
    "Calcula el valor del auxilio de incapacidad por enfermedad general o accidente laboral.",
  intro:
    "Calcula cuánto se reconoce por una incapacidad temporal. Para la enfermedad general aplica los porcentajes legales por tramos (días 1 a 90 y días 91 a 180) y para el accidente laboral el 100 % del salario a cargo de la ARL. Verifica el máximo de 180 días y muestra el detalle por tramo.",
  heading: "Incapacidades en Colombia: valor del auxilio por enfermedad y accidente",
  icon: "HeartPulse",
  engineKey: "disability-leave",
  fields: [
    {
      name: "salarioMensual",
      label: "Salario mensual",
      type: "currency",
      required: true,
      defaultValue: 3000000,
      placeholder: "3.000.000",
      help: "Salario mensual devengado, sin auxilio de transporte.",
    },
    {
      name: "diasIncapacidad",
      label: "Días de incapacidad",
      type: "integer",
      required: true,
      defaultValue: 30,
      min: 1,
      max: MAX_DISABILITY_DAYS,
      step: 1,
      help: "Días calendario reconocidos. El máximo legal es 180 días.",
    },
    {
      name: "tipo",
      label: "Tipo de incapacidad",
      type: "select",
      required: true,
      defaultValue: "enfermedad-general",
      options: [
        { value: "enfermedad-general", label: "Enfermedad general" },
        { value: "accidente-laboral", label: "Accidente de trabajo o enfermedad laboral" },
      ],
    },
  ],
  schema: inputSchema,
  params: PARAMS,
  calculate,
  formulas: [
    {
      title: "Enfermedad general — primer tramo",
      expression: "valor = salario ÷ 30 × días (1 a 90) × porcentaje 1-90 ÷ 100",
      explanation:
        "El auxilio equivale a las dos terceras partes del salario durante los primeros 90 días (CST art. 227).",
    },
    {
      title: "Enfermedad general — segundo tramo",
      expression: "valor = salario ÷ 30 × días (91 a 180) × porcentaje 91-180 ÷ 100",
      explanation:
        "Desde el día 91 y hasta el 180 el auxilio equivale a la mitad del salario.",
    },
    {
      title: "Accidente de trabajo o enfermedad laboral",
      expression: "valor = salario ÷ 30 × días × 100 %",
      explanation:
        "La incapacidad temporal por riesgo laboral se reconoce al 100 % y está a cargo de la ARL.",
    },
  ],
  examples: [
    {
      title: "Incapacidad por enfermedad general de 10 días",
      inputs: {
        salarioMensual: 3000000,
        diasIncapacidad: 10,
        tipo: "enfermedad-general",
      },
      result: "Subsidio: 666.700",
      explanation:
        "3.000.000 ÷ 30 × 10 × 66,67 % = 666.700, con el porcentaje legal del primer tramo.",
    },
    {
      title: "Incapacidad de 150 días por enfermedad general",
      inputs: {
        salarioMensual: 3000000,
        diasIncapacidad: 150,
        tipo: "enfermedad-general",
      },
      result: "Primer tramo 6.000.300 + segundo tramo 3.000.000 = 9.000.300",
      explanation:
        "90 días al 66,67 % y 60 días al 50 %: 6.000.300 + 3.000.000.",
    },
    {
      title: "Incapacidad de 30 días por accidente laboral",
      inputs: {
        salarioMensual: 3000000,
        diasIncapacidad: 30,
        tipo: "accidente-laboral",
      },
      result: "Subsidio: 3.000.000",
      explanation: "3.000.000 ÷ 30 × 30 × 100 % = 3.000.000, a cargo de la ARL.",
    },
  ],
  faqs: [
    {
      question: "¿Cuánto se paga por una incapacidad por enfermedad general?",
      answer:
        "El auxilio equivale a las dos terceras partes del salario durante los primeros 90 días y a la mitad desde el día 91 hasta el 180 (CST art. 227). La calculadora aplica los porcentajes verificados del periodo.",
    },
    {
      question: "¿Quién paga la incapacidad?",
      answer:
        "En enfermedad general, los dos primeros días tienen un tratamiento especial a cargo del empleador y el resto se reconoce por la EPS. En accidente de trabajo o enfermedad laboral la incapacidad está a cargo de la ARL.",
    },
    {
      question: "¿Qué pasa después de los 180 días?",
      answer:
        "El auxilio por enfermedad general se reconoce hasta por 180 días. Superado ese plazo se evalúan otras prestaciones, como la pensión de invalidez, según el caso. Esta calculadora no estima esos escenarios.",
    },
    {
      question: "¿La incapacidad incluye el auxilio de transporte?",
      answer:
        "No. El cálculo se hace sobre el salario devengado y no sobre el auxilio de transporte.",
    },
    {
      question: "¿Puedo calcular una incapacidad de más de 180 días?",
      answer:
        "No. El campo limita los días a 180 porque el auxilio por enfermedad general tiene ese tope legal. Para escenarios posteriores se requiere evaluar otras prestaciones.",
    },
  ],
  sources: [
    {
      label: "Código Sustantivo del Trabajo",
      normativeRef:
        "Art. 227: auxilio monetario por incapacidad originada en enfermedad no profesional, hasta 180 días (dos terceras partes los primeros 90 y la mitad el resto).",
    },
    {
      label: "Ley 100 de 1993 — Sistema General de Seguridad Social en Salud",
      normativeRef:
        "Art. 206: reconocimiento de incapacidades en el régimen contributivo y de las originadas en enfermedad profesional y accidente de trabajo.",
    },
    {
      label: "Decreto 1295 de 1994",
      normativeRef:
        "Organización y administración del Sistema General de Riesgos Profesionales (hoy Riesgos Laborales); prestaciones por incapacidad temporal.",
    },
    {
      label: "Parámetros legales del periodo",
      normativeRef:
        "Claves incapacidad-porcentaje-1-90 e incapacidad-porcentaje-91-180 verificadas en el repositorio de parámetros legales de CalculaCO.",
    },
  ],
  lastReviewedAt: "2026-12-03",
  related: ["salario-neto", "seguridad-social", "salario-integral", "liquidacion-laboral"],
};
