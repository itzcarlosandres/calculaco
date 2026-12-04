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
 * Cesantías (Colombia).
 *
 * Reglas del motor:
 * - 30 días de salario por año de servicio, proporcional por fracción
 *   (parámetro `cesantias-dias`), con año comercial de 360 días.
 * - Base: salario mensual + auxilio de transporte cuando el salario no supera el
 *   umbral legal de SMMLV.
 * - Redondeo HALF_UP al peso.
 * - Los intereses sobre cesantías se calculan en su propia calculadora.
 *
 * Unidades de los parámetros: monetarios en pesos COP; `cesantias-dias` en días
 * de salario; `auxilio-transporte-umbral-smmlv` en múltiplos del SMMLV.
 */

const dateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Usa el formato AAAA-MM-DD");

const inputSchema = z.object({
  salarioMensual: z.coerce.number().finite().min(0).max(1_000_000_000_000),
  fechaIngreso: dateString,
  fechaRetiro: dateString,
  recibeAuxilioTransporte: z.enum(["si", "no"]).default("si"),
});

type Input = z.infer<typeof inputSchema>;

const PARAM_REQUIREMENTS: ParamRequirement[] = [
  { key: "smmlv", label: "Salario mínimo mensual legal vigente (SMMLV)", required: true },
  { key: "auxilio-transporte", label: "Auxilio de transporte", required: true },
  {
    key: "auxilio-transporte-umbral-smmlv",
    label: "Umbral de SMMLV para el auxilio de transporte",
    required: true,
  },
  { key: "cesantias-dias", label: "Días de cesantías por año", required: true },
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
      "Las cesantías necesitan parámetros legales verificados (SMMLV, auxilio de transporte, umbral del auxilio y días de cesantías).",
    );
  }

  if (input.salarioMensual <= 0) {
    return {
      headline: [],
      breakdown: [],
      notes: [],
      warnings: [
        {
          message: "El salario mensual debe ser mayor que cero para calcular las cesantías.",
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
            "La fecha de retiro debe ser posterior a la fecha de ingreso para liquidar cesantías.",
          severity: "danger",
        },
      ],
    };
  }

  const notes: string[] = [];
  const warnings: CalcResult["warnings"] = [];

  const smmlv = context.valueOf("smmlv");
  const auxilioTransporte = context.valueOf("auxilio-transporte");
  const umbralAuxilio = context.valueOf("auxilio-transporte-umbral-smmlv");
  const cesantiasDias = context.valueOf("cesantias-dias");

  const diasCalendario = diffDays(ingreso, retiro);
  const diasServicio = commercialDays(ingreso, retiro);

  const limiteAuxilio = smmlv * umbralAuxilio;
  let auxilioAplicado = 0;
  if (input.recibeAuxilioTransporte === "si") {
    if (input.salarioMensual <= limiteAuxilio) {
      auxilioAplicado = auxilioTransporte;
    } else {
      warnings.push({
        message: `El auxilio de transporte no aplica: el salario supera el umbral de ${formatNumber(umbralAuxilio, 0)} SMMLV (${formatCop(limiteAuxilio)}).`,
        severity: "warning",
      });
    }
  }

  const base = input.salarioMensual + auxilioAplicado;
  const diasCesantiasCausados = (cesantiasDias * diasServicio) / 360;
  const cesantias = roundPeso((base * cesantiasDias * diasServicio) / 10_800);

  notes.push(
    "Redondeo: el valor se calcula con precisión completa y se redondea HALF_UP al peso.",
    "Días de servicio: año comercial de 360 días (meses de 30). Un año completo genera exactamente 30 días de cesantías; los días calendario se muestran como referencia.",
    "Base: se incluye el auxilio de transporte cuando el salario no supera el umbral legal de SMMLV y el trabajador manifestó recibirlo.",
    "Las cesantías se consignan anualmente al fondo de cesantías o se pagan directamente al trabajador cuando el empleador está autorizado; este motor no define el mecanismo de consignación.",
    "No se calculan intereses sobre cesantías: usa la calculadora de intereses de cesantías con el saldo correspondiente.",
    "Salario fijo: si el salario varió, ingresa el promedio del periodo; el motor no reconstruye promedios.",
  );

  return {
    headline: [
      {
        label: "Cesantías causadas",
        value: cesantias,
        format: "currency",
        emphasis: "primary",
      },
      {
        label: "Días de cesantías causados",
        value: Number(diasCesantiasCausados.toFixed(2)),
        format: "days",
      },
      { label: "Base de cálculo", value: base, format: "currency" },
    ],
    breakdown: [
      {
        label: "Días de servicio liquidables",
        value: diasServicio,
        format: "days",
        note: `Días calendario entre las fechas: ${diasCalendario}.`,
      },
      { label: "Salario mensual", value: input.salarioMensual, format: "currency" },
      ...(auxilioAplicado > 0
        ? [
            {
              label: "Auxilio de transporte",
              value: auxilioAplicado,
              format: "currency" as const,
              indent: true,
            },
          ]
        : []),
      {
        label: "Días de cesantías causados",
        value: Number(diasCesantiasCausados.toFixed(4)),
        format: "days",
        note: `${formatNumber(cesantiasDias, 0)} días anuales × ${formatNumber(diasServicio, 0)} ÷ 360.`,
      },
      { label: "Cesantías", value: cesantias, format: "currency", total: true },
    ],
    notes,
    warnings,
    summary: `Cesantías por ${formatNumber(diasServicio, 0)} día(s): ${formatCop(base)} × ${formatNumber(cesantiasDias, 0)} × ${formatNumber(diasServicio, 0)} ÷ 10.800 = ${formatCop(cesantias)}.`,
  };
}

export const cesantiasCalculator: CalculatorDefinition<Input> = {
  slug: "cesantias",
  category: "laboral",
  name: "Calculadora de cesantías",
  shortDescription:
    "Calcula las cesantías causadas por un periodo: 30 días de salario por año, proporcional.",
  intro:
    "Calcula las cesantías que se causan durante un periodo de trabajo en Colombia: 30 días de salario por cada año de servicio, proporcional a los días laborados. Incluye el auxilio de transporte en la base cuando el salario no supera los 2 SMMLV y usa el año comercial de 360 días para que un año completo equivalga exactamente a un salario mensual.",
  heading: "Calculadora de cesantías en Colombia",
  icon: "Landmark",
  engineKey: "severance-fund",
  fields: [
    {
      name: "salarioMensual",
      label: "Salario mensual",
      type: "currency",
      required: true,
      defaultValue: 2_000_000,
      placeholder: "2.000.000",
      help: "Salario base mensual sin auxilio de transporte.",
    },
    {
      name: "fechaIngreso",
      label: "Fecha de ingreso",
      type: "date",
      required: true,
      help: "Primer día del periodo que vas a liquidar.",
    },
    {
      name: "fechaRetiro",
      label: "Fecha de corte o retiro",
      type: "date",
      required: true,
      help: "Fin del periodo. El día de corte no se cuenta como día de servicio.",
    },
    {
      name: "recibeAuxilioTransporte",
      label: "¿Recibe auxilio de transporte?",
      type: "select",
      required: true,
      defaultValue: "si",
      options: [
        { value: "si", label: "Sí" },
        { value: "no", label: "No" },
      ],
      help: "Solo aplica si el salario no supera el umbral legal (2 SMMLV).",
    },
  ],
  schema: inputSchema,
  params: PARAM_REQUIREMENTS,
  calculate,
  formulas: [
    {
      title: "Cesantías proporcionales",
      expression:
        "cesantías = (salario + auxilio) × días_cesantías × días_servicio ÷ 10.800",
      explanation:
        "Con 30 días anuales equivale a salario × días ÷ 360. El auxilio se incluye solo si el salario no supera el umbral legal.",
    },
    {
      title: "Días de cesantías causados",
      expression: "días_causados = días_cesantías × días_servicio ÷ 360",
      explanation:
        "Un año comercial completo genera 30 días de cesantías; el resultado permite verificar la proporción.",
    },
  ],
  examples: [
    {
      title: "Año completo de servicio",
      inputs: {
        salarioMensual: 2_000_000,
        fechaIngreso: "2026-01-01",
        fechaRetiro: "2026-12-31",
        recibeAuxilioTransporte: "no",
      },
      result: "Cesantías: 2.000.000",
      explanation:
        "360 días de servicio generan exactamente 30 días de salario: 2.000.000 × 360 ÷ 360 = 2.000.000.",
    },
    {
      title: "Periodo proporcional de tres meses",
      inputs: {
        salarioMensual: 2_000_000,
        fechaIngreso: "2026-01-01",
        fechaRetiro: "2026-04-01",
        recibeAuxilioTransporte: "no",
      },
      result: "Cesantías: 500.000",
      explanation:
        "90 días de servicio son la cuarta parte del año comercial: 2.000.000 × 90 ÷ 360 = 500.000.",
    },
    {
      title: "Un día de servicio",
      inputs: {
        salarioMensual: 2_000_000,
        fechaIngreso: "2026-01-01",
        fechaRetiro: "2026-01-02",
        recibeAuxilioTransporte: "no",
      },
      result: "Cesantías: 5.556",
      explanation:
        "2.000.000 ÷ 360 = 5.555,55; redondeado HALF_UP al peso da 5.556.",
    },
  ],
  faqs: [
    {
      question: "¿Cómo se calculan las cesantías por menos de un año?",
      answer:
        "Se toma el salario mensual y se multiplica por los días de servicio, dividido entre 360. Un año completo equivale a 30 días de salario; un semestre, a 15 días.",
    },
    {
      question: "¿El auxilio de transporte cuenta para las cesantías?",
      answer:
        "Sí, el auxilio de transporte se incluye en la base de cesantías cuando el trabajador tiene derecho a él (salario igual o inferior a 2 SMMLV). La herramienta lo aplica automáticamente según los parámetros legales vigentes.",
    },
    {
      question: "¿Las cesantías se pagan directamente al trabajador?",
      answer:
        "Las cesantías se consignan anualmente en el fondo de cesantías que elija el trabajador. Solo en los casos autorizados por la ley el empleador liquida y paga directamente al terminar el contrato. Esta herramienta calcula el valor causado, no el mecanismo de pago.",
    },
    {
      question: "¿Los intereses sobre cesantías están incluidos?",
      answer:
        "No. Esta calculadora solo estima el capital de cesantías. Los intereses del 12 % anual se calculan aparte, sobre el saldo de cesantías, con la calculadora de intereses de cesantías.",
    },
    {
      question: "¿Qué pasa si trabajé en un año bisiesto?",
      answer:
        "El motor usa año comercial de 360 días, por lo que febrero 29 no altera la proporción: un periodo de enero 1 a diciembre 31 sigue equivaliendo a 360 días de servicio y a 30 días de cesantías.",
    },
  ],
  sources: [
    {
      label: "Código Sustantivo del Trabajo",
      normativeRef:
        "Art. 249: auxilio de cesantía equivalente a un mes de salario por cada año de servicio y proporcionalmente por fracciones de año.",
    },
    {
      label: "Ley 50 de 1990",
      normativeRef:
        "Arts. 98 y 99: régimen de cesantías, consignación en fondos y pago de intereses.",
    },
    {
      label: "Decreto 1258 de 1959",
      normativeRef:
        "Reglamenta el auxilio de transporte y su inclusión en la base de cesantías.",
    },
  ],
  lastReviewedAt: "2026-12-03",
  related: [
    "liquidacion-laboral",
    "intereses-de-cesantias",
    "prima-de-servicios",
    "vacaciones",
  ],
};
