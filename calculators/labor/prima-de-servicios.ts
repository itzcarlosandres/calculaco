import { z } from "zod";

import { inclusiveDaysBetween, semesterRange } from "@/lib/dates";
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
 * Prima de servicios (Colombia).
 *
 * Reglas del motor:
 * - Se causa por semestre (enero–junio y julio–diciembre) y se paga en dos
 *   cuotas: a más tardar el 30 de junio y el 20 de diciembre (art. 306 CST).
 * - Fórmula: prima = (salario + auxilio) × días_prima × días_trabajados ÷ 10.800,
 *   equivalente a salario × días ÷ 360 con los 30 días estatutarios.
 * - El auxilio de transporte se incluye en la base solo si el salario no supera
 *   el umbral legal (2 SMMLV por defecto, parámetro
 *   `auxilio-transporte-umbral-smmlv`).
 * - Los días se limitan a los días calendario del semestre elegido.
 * - Redondeo HALF_UP al peso en el total.
 *
 * Unidades de los parámetros: monetarios en pesos COP; `prima-dias` en días de
 * salario; `auxilio-transporte-umbral-smmlv` en múltiplos del SMMLV.
 */

const inputSchema = z.object({
  anio: z.coerce.number().int().min(2000).max(2100),
  semestre: z.enum(["1", "2"]),
  diasTrabajados: z.coerce.number().int().min(0).max(186),
  salarioPromedio: z.coerce.number().finite().min(0).max(1_000_000_000_000),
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
  { key: "prima-dias", label: "Días de prima de servicios por año", required: true },
];

function calculate(input: Input, context: CalcContext): CalcResult {
  const gate = gateParameters(PARAM_REQUIREMENTS, context);
  if (!gate.ok) {
    return blockedResult(
      [...gate.missing, ...gate.pending],
      "La prima de servicios necesita parámetros legales verificados (SMMLV, auxilio de transporte, umbral del auxilio y días de prima).",
    );
  }

  if (input.salarioPromedio <= 0) {
    return {
      headline: [],
      breakdown: [],
      notes: [],
      warnings: [
        {
          message:
            "El salario promedio debe ser mayor que cero para calcular la prima de servicios.",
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
  const primaDias = context.valueOf("prima-dias");

  const semestre = input.semestre === "1" ? 1 : 2;
  const rango = semesterRange(input.anio, semestre);
  const diasDelSemestre = inclusiveDaysBetween(rango.start, rango.end);

  let diasTrabajados = input.diasTrabajados;
  if (diasTrabajados > diasDelSemestre) {
    warnings.push({
      message: `Los días trabajados (${formatNumber(diasTrabajados, 0)}) superan los ${formatNumber(diasDelSemestre, 0)} días calendario del semestre: se limitan al total del semestre.`,
      severity: "warning",
    });
    diasTrabajados = diasDelSemestre;
  }

  if (diasTrabajados === 0) {
    warnings.push({
      message:
        "No hay días trabajados en el semestre: la prima causada es cero.",
      severity: "info",
    });
  }

  const limiteAuxilio = smmlv * umbralAuxilio;
  let auxilioAplicado = 0;
  if (input.salarioPromedio <= limiteAuxilio) {
    auxilioAplicado = auxilioTransporte;
  }

  const base = input.salarioPromedio + auxilioAplicado;
  const diasPrimaCausados = (primaDias * diasTrabajados) / 360;
  const prima = roundPeso((base * primaDias * diasTrabajados) / 10_800);

  const pagoLimite =
    semestre === 1
      ? `30 de junio de ${input.anio}`
      : `20 de diciembre de ${input.anio}`;

  notes.push(
    `Prima causada en el semestre ${semestre} de ${input.anio}. Plazo legal de pago: ${pagoLimite} (art. 306 CST).`,
    "Redondeo: el valor se calcula con precisión completa y se redondea HALF_UP al peso.",
    "Días: la prima se causa por días calendario trabajados dentro del semestre; el motor limita el dato a los días calendario del semestre elegido.",
    auxilioAplicado > 0
      ? "El auxilio de transporte se incluye en la base porque el salario no supera el umbral legal."
      : `El auxilio de transporte no se incluye: el salario supera el umbral de ${formatNumber(umbralAuxilio, 0)} SMMLV (${formatCop(limiteAuxilio)}).`,
    "Si el salario varió durante el semestre, usa el promedio de los salarios devengados; el motor no reconstruye promedios mensuales.",
    "No se incluyen bonificaciones extralegales, comisiones ocasionales ni otros conceptos no salariales.",
  );

  return {
    headline: [
      {
        label: "Prima de servicios causada",
        value: prima,
        format: "currency",
        emphasis: "primary",
      },
      {
        label: "Base de cálculo",
        value: base,
        format: "currency",
        hint: auxilioAplicado > 0 ? "Incluye auxilio de transporte" : "Sin auxilio de transporte",
      },
    ],
    breakdown: [
      {
        label: `Semestre ${semestre} de ${input.anio}`,
        value: `${rango.start.day}/${rango.start.month}/${rango.start.year} – ${rango.end.day}/${rango.end.month}/${rango.end.year}`,
        format: "text",
      },
      {
        label: "Días trabajados en el semestre",
        value: diasTrabajados,
        format: "days",
        note: `${formatNumber(diasDelSemestre, 0)} días calendario tiene el semestre.`,
      },
      { label: "Salario promedio mensual", value: input.salarioPromedio, format: "currency" },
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
        label: "Días de prima causados",
        value: Number(diasPrimaCausados.toFixed(4)),
        format: "days",
        note: `${formatNumber(primaDias, 0)} días anuales × ${formatNumber(diasTrabajados, 0)} ÷ 360.`,
      },
      {
        label: "Prima de servicios",
        value: prima,
        format: "currency",
        total: true,
      },
    ],
    notes,
    warnings,
    summary: `Prima del semestre ${semestre} de ${input.anio}: base ${formatCop(base)} × ${formatNumber(diasTrabajados, 0)} días ÷ 360 = ${formatCop(prima)}.`,
  };
}

export const primaDeServiciosCalculator: CalculatorDefinition<Input> = {
  slug: "prima-de-servicios",
  category: "laboral",
  name: "Calculadora de prima de servicios",
  shortDescription:
    "Calcula la prima de servicios de un semestre, proporcional a los días trabajados.",
  intro:
    "Calcula cuánto le corresponde de prima de servicios a un trabajador por el semestre en curso o por una fracción de él. La prima equivale a 30 días de salario por año y se paga en dos cuotas: a más tardar el 30 de junio y el 20 de diciembre. La herramienta incluye el auxilio de transporte en la base cuando el salario no supera los 2 SMMLV y limita los días a los del semestre seleccionado.",
  heading: "Calculadora de prima de servicios en Colombia",
  icon: "Gift",
  engineKey: "service-bonus",
  fields: [
    {
      name: "anio",
      label: "Año",
      type: "integer",
      required: true,
      defaultValue: 2026,
      min: 2000,
      max: 2100,
      help: "Año al que pertenece el semestre que vas a liquidar.",
    },
    {
      name: "semestre",
      label: "Semestre",
      type: "select",
      required: true,
      defaultValue: "1",
      options: [
        { value: "1", label: "Primer semestre (enero – junio)" },
        { value: "2", label: "Segundo semestre (julio – diciembre)" },
      ],
    },
    {
      name: "diasTrabajados",
      label: "Días trabajados en el semestre",
      type: "integer",
      required: true,
      defaultValue: 180,
      min: 0,
      max: 186,
      help: "Días calendario laborados dentro del semestre. Se limita al total de días del semestre.",
    },
    {
      name: "salarioPromedio",
      label: "Salario promedio mensual",
      type: "currency",
      required: true,
      defaultValue: 4_000_000,
      placeholder: "4.000.000",
      help: "Promedio de los salarios devengados en el semestre, sin auxilio de transporte.",
    },
  ],
  schema: inputSchema,
  params: PARAM_REQUIREMENTS,
  calculate,
  formulas: [
    {
      title: "Prima de servicios proporcional",
      expression:
        "prima = (salario + auxilio) × días_prima × días_trabajados ÷ 10.800",
      explanation:
        "Con los 30 días estatutarios equivale a salario × días ÷ 360. El auxilio de transporte se suma solo si el salario no supera el umbral legal.",
    },
    {
      title: "Días de prima causados",
      expression: "días_prima_causados = días_prima × días_trabajados ÷ 360",
      explanation:
        "Sirve para verificar el resultado: 180 días de trabajo generan 15 días de prima, medio salario mensual.",
    },
  ],
  examples: [
    {
      title: "Semestre completo con salario alto",
      inputs: {
        anio: 2026,
        semestre: "1",
        diasTrabajados: 180,
        salarioPromedio: 4_000_000,
      },
      result: "Prima: 2.000.000",
      explanation:
        "180 días de un año comercial de 360 equivalen a medio año: 4.000.000 × 180 ÷ 360 = 2.000.000. No hay auxilio de transporte porque el salario supera el umbral de 2 SMMLV.",
    },
    {
      title: "Prima proporcional por tres meses",
      inputs: {
        anio: 2026,
        semestre: "2",
        diasTrabajados: 90,
        salarioPromedio: 4_000_000,
      },
      result: "Prima: 1.000.000",
      explanation:
        "90 días equivalen a la cuarta parte del año comercial: 4.000.000 × 90 ÷ 360 = 1.000.000.",
    },
  ],
  faqs: [
    {
      question: "¿Cuánto es la prima de servicios por un semestre completo?",
      answer:
        "La prima equivale a 30 días de salario por año, pagaderos en dos cuotas. Un semestre completo (180 días de un año comercial de 360) genera medio salario mensual, es decir, 15 días de salario.",
    },
    {
      question: "¿Cuándo se paga la prima de servicios?",
      answer:
        "La primera cuota se paga a más tardar el 30 de junio y la segunda a más tardar el 20 de diciembre, según el art. 306 del Código Sustantivo del Trabajo.",
    },
    {
      question: "¿El auxilio de transporte hace parte de la base de la prima?",
      answer:
        "Sí, cuando el trabajador tiene derecho a él (salario igual o inferior a 2 SMMLV). La herramienta lo incluye automáticamente con el valor del auxilio vigente y el umbral configurado en los parámetros legales.",
    },
    {
      question: "¿La prima se causa si trabajé solo unos días del semestre?",
      answer:
        "Sí. La prima es proporcional a los días trabajados: se multiplica el salario por los días laborados y se divide entre 360. Por eso la herramienta pide los días trabajados dentro del semestre.",
    },
    {
      question: "¿La prima aplica a todos los trabajadores?",
      answer:
        "La prima de servicios del art. 306 CST aplica a los trabajadores vinculados con contrato de trabajo, incluidos los que laboran por días o por horas. Este motor no estima casos especiales de salario integral ni de trabajadores con régimen propio.",
    },
  ],
  sources: [
    {
      label: "Código Sustantivo del Trabajo",
      normativeRef:
        "Art. 306: prima de servicios equivalente a 30 días de salario por año, pagadera en dos cuotas (junio y diciembre); art. 307.",
    },
    {
      label: "Decreto 1258 de 1959",
      normativeRef:
        "Reglamenta el auxilio de transporte y su inclusión en la base de prima de servicios.",
    },
  ],
  lastReviewedAt: "2026-12-03",
  related: [
    "liquidacion-laboral",
    "cesantias",
    "intereses-de-cesantias",
    "vacaciones",
  ],
};
