import { z } from "zod";

import { formatPercentValue } from "@/lib/format";
import { formatCop, pctOf, roundPeso } from "@/lib/money";

import {
  type CalcContext,
  type CalcResult,
  type CalculatorDefinition,
  type ParamRequirement,
} from "../types";
import { blockedIfMissing, proportionalAmount } from "./b-shared";

/**
 * Calculadora de salario integral (Colombia).
 *
 * Marco legal (Código Sustantivo del Trabajo, art. 132, modificado por la Ley 50
 * de 1990):
 * - Solo puede pactarse cuando el salario ordinario supera 10 SMMLV.
 * - Compensa de antemano prestaciones sociales, recargos nocturnos, extras,
 *   dominicales y festivos, primas legales y extralegales, cesantías e intereses,
 *   subsidios y suministros en especie. **No** incluye las vacaciones.
 * - No puede ser inferior a 10 SMMLV más el factor prestacional de la empresa,
 *   que a su vez no puede ser inferior al 30 % de esos 10 SMMLV.
 *
 * El factor prestacional se lee del parámetro `salario-integral-recargo`; nunca se
 * escribe en el motor. La comparación con el salario ordinario usa las
 * provisiones mensuales de prima, cesantías e intereses, también parametrizadas.
 */

const FACTOR_MINIMO = 30;

const PARAMS: ParamRequirement[] = [
  { key: "salario-integral-recargo", label: "Factor prestacional del salario integral (%)", required: true },
  { key: "smmlv", label: "Salario mínimo mensual legal vigente (SMMLV)", required: true },
  { key: "prima-dias", label: "Días de prima de servicios por año", required: true },
  { key: "cesantias-dias", label: "Días de cesantías por año", required: true },
  { key: "intereses-cesantias", label: "Interés anual sobre cesantías (%)", required: true },
];

const inputSchema = z.object({
  salarioOrdinario: z.coerce.number().finite().min(0).max(1_000_000_000_000),
  minimoSmmlv: z.coerce.number().finite().min(1).max(50).default(10),
});

type Input = z.infer<typeof inputSchema>;

function calculate(input: Input, context: CalcContext): CalcResult {
  const blocked = blockedIfMissing(context, PARAMS);
  if (blocked) return blocked;

  const factor = context.valueOf("salario-integral-recargo");
  const smmlv = context.valueOf("smmlv");
  const primaDias = context.valueOf("prima-dias");
  const cesantiasDias = context.valueOf("cesantias-dias");
  const interesesPct = context.valueOf("intereses-cesantias");

  const warnings: CalcResult["warnings"] = [];
  const notes: string[] = [];

  const salarioIntegral = roundPeso(input.salarioOrdinario * (1 + factor / 100));
  const minimoLegal = roundPeso(smmlv * input.minimoSmmlv * (1 + factor / 100));
  const umbralOrdinario = roundPeso(smmlv * input.minimoSmmlv);
  const cumpleMinimo = salarioIntegral >= minimoLegal;
  const esElegible = input.salarioOrdinario > umbralOrdinario;

  const factorEfectivoPct = roundPeso(factor);
  const prima = proportionalAmount(input.salarioOrdinario, 100, primaDias, 360);
  const cesantias = proportionalAmount(input.salarioOrdinario, 100, cesantiasDias, 360);
  const intereses = pctOf(cesantias, interesesPct);
  const totalOrdinario = roundPeso(input.salarioOrdinario + prima + cesantias + intereses);
  const diferencia = roundPeso(salarioIntegral - totalOrdinario);

  if (factor < FACTOR_MINIMO) {
    warnings.push({
      message: `El factor prestacional es ${formatPercentValue(factor)} y no puede ser inferior al 30 % del salario ordinario (CST art. 132). Revisa el parámetro vigente.`,
      severity: "danger",
    });
  }

  if (!cumpleMinimo) {
    warnings.push({
      message: `El salario integral no alcanza el mínimo legal: ${input.minimoSmmlv} SMMLV más el factor prestacional (${formatCop(minimoLegal)}).`,
      severity: "danger",
    });
  }

  if (!esElegible) {
    warnings.push({
      message: `El salario integral solo puede pactarse cuando el salario ordinario supera ${input.minimoSmmlv} SMMLV (${formatCop(umbralOrdinario)}). El salario ingresado no alcanza ese umbral.`,
      severity: "warning",
    });
  }

  if (diferencia < 0) {
    warnings.push({
      message:
        "Con estos parámetros, el salario integral no supera el paquete ordinario (salario más provisiones). Revisa el factor y las condiciones pactadas.",
      severity: "info",
    });
  }

  notes.push(
    "El salario integral compensa de antemano prima de servicios, cesantías, intereses sobre cesantías, recargos por trabajo nocturno, extra, dominical y festivo, y primas extralegales. No incluye las vacaciones, que se liquidan por separado (CST art. 132).",
  );
  notes.push(
    "La comparación usa provisiones mensuales: prima = salario × días de prima ÷ 360; cesantías = salario × días de cesantías ÷ 360; intereses = cesantías × interés anual ÷ 100. Excluye recargos variables y vacaciones, que se pagan aparte en ambos escenarios.",
  );
  notes.push(
    "Los aportes a SENA, ICBF y cajas de compensación se disminuyen en 30 % cuando existe salario integral (CST art. 132, num. 3); las cotizaciones a seguridad social no se exoneran.",
  );
  notes.push(
    "Redondeo: los importes se calculan con aritmética decimal y se redondean al peso con HALF_UP.",
  );

  return {
    headline: [
      {
        label: "Salario integral mensual",
        value: salarioIntegral,
        format: "currency",
        emphasis: "primary",
        hint: `Factor del ${formatPercentValue(factor)}`,
      },
      {
        label: "Mínimo legal",
        value: minimoLegal,
        format: "currency",
        emphasis: cumpleMinimo ? "neutral" : "warning",
      },
      {
        label: "Diferencia frente al paquete ordinario",
        value: diferencia,
        format: "currency",
        emphasis: diferencia >= 0 ? "positive" : "warning",
      },
    ],
    breakdown: [
      { label: "Salario ordinario", value: input.salarioOrdinario, format: "currency" },
      { label: "Factor prestacional", value: factorEfectivoPct, format: "percent" },
      { label: "Salario integral", value: salarioIntegral, format: "currency", total: true },
      { label: "Mínimo legal", value: minimoLegal, format: "currency", note: `${input.minimoSmmlv} SMMLV más el factor` },
      { label: "Prima de servicios (provisión mensual)", value: prima, format: "currency", indent: true },
      { label: "Cesantías (provisión mensual)", value: cesantias, format: "currency", indent: true },
      { label: "Intereses sobre cesantías (provisión mensual)", value: intereses, format: "currency", indent: true },
      { label: "Total paquete ordinario", value: totalOrdinario, format: "currency", total: true },
      { label: "Diferencia a favor del salario integral", value: diferencia, format: "currency", total: true },
    ],
    notes,
    warnings,
    summary: `Salario ordinario ${formatCop(input.salarioOrdinario)} × (1 + ${formatPercentValue(factor)}) = salario integral ${formatCop(salarioIntegral)}; mínimo legal ${formatCop(minimoLegal)}.`,
  };
}

export const integralSalaryCalculator: CalculatorDefinition<Input> = {
  slug: "salario-integral",
  category: "laboral",
  name: "Calculadora de salario integral",
  shortDescription:
    "Calcula el salario integral, verifica el mínimo legal y compáralo con el salario ordinario.",
  intro:
    "El salario integral es una modalidad en la que el empleador paga de antemano las prestaciones sociales y los recargos, además del salario ordinario. Esta calculadora aplica el factor prestacional vigente, verifica el mínimo legal de 10 SMMLV más el factor y compara el resultado con el paquete que recibirías con un salario ordinario.",
  heading: "Salario integral en Colombia: factor prestacional y mínimo legal",
  icon: "BadgePercent",
  engineKey: "integral-salary",
  fields: [
    {
      name: "salarioOrdinario",
      label: "Salario ordinario mensual",
      type: "currency",
      required: true,
      defaultValue: 30000000,
      placeholder: "30.000.000",
      help: "Salario base sin incluir el factor prestacional.",
    },
    {
      name: "minimoSmmlv",
      label: "Mínimo legal (SMMLV)",
      type: "number",
      advanced: true,
      defaultValue: 10,
      min: 1,
      max: 50,
      step: 1,
      help: "Base mínima en SMMLV antes del factor prestacional (CST art. 132). Se expone como dato editable para que puedas verificar el mínimo vigente.",
    },
  ],
  schema: inputSchema,
  params: PARAMS,
  calculate,
  formulas: [
    {
      title: "Salario integral",
      expression: "salario integral = salario ordinario × (1 + factor prestacional ÷ 100)",
      explanation:
        "El factor prestacional es el recargo que compensa las prestaciones y los recargos incluidos.",
    },
    {
      title: "Mínimo legal",
      expression: "mínimo = mínimo en SMMLV × SMMLV × (1 + factor ÷ 100)",
      explanation:
        "El salario integral no puede ser inferior a 10 SMMLV más el factor prestacional de la empresa (CST art. 132).",
    },
    {
      title: "Paquete ordinario equivalente",
      expression:
        "ordinario = salario + prima + cesantías + intereses; prima = salario × días prima ÷ 360; cesantías = salario × días cesantías ÷ 360; intereses = cesantías × interés anual ÷ 100",
      explanation:
        "Permite comparar el salario integral con lo que se causaría mes a mes en un salario ordinario, sin incluir vacaciones ni recargos variables.",
    },
  ],
  examples: [
    {
      title: "Salario ordinario de 30.000.000 con factor del 30 %",
      inputs: { salarioOrdinario: 30000000, minimoSmmlv: 10 },
      result: "Salario integral: 39.000.000",
      explanation: "30.000.000 × (1 + 30 %) = 39.000.000.",
    },
    {
      title: "Comparación con el paquete ordinario",
      inputs: { salarioOrdinario: 30000000, minimoSmmlv: 10 },
      result: "Paquete ordinario 35.300.000 · Diferencia 3.700.000",
      explanation:
        "Con 30 días de prima y cesantías y 12 % de intereses: prima 2.500.000 + cesantías 2.500.000 + intereses 300.000 = 35.300.000; el integral (39.000.000) supera el paquete en 3.700.000.",
    },
    {
      title: "Salario ordinario que no alcanza el umbral de 10 SMMLV",
      inputs: { salarioOrdinario: 5000000, minimoSmmlv: 10 },
      result: "Advertencia: no es posible pactar salario integral",
      explanation:
        "El salario integral solo aplica cuando el salario ordinario supera 10 SMMLV; en ese caso la calculadora muestra el resultado con una advertencia.",
    },
  ],
  faqs: [
    {
      question: "¿Qué incluye el salario integral?",
      answer:
        "Incluye el pago de prestaciones sociales (prima de servicios, cesantías e intereses), recargos por trabajo nocturno, extraordinario, dominical y festivo, y primas extralegales. No incluye las vacaciones, que se liquidan por separado.",
    },
    {
      question: "¿Cuál es el mínimo del salario integral?",
      answer:
        "No puede ser inferior a 10 SMMLV más el factor prestacional de la empresa, que no puede ser inferior al 30 % de esos 10 SMMLV. Por eso el mínimo con el factor base es 10 SMMLV × 1,30.",
    },
    {
      question: "¿Cuándo puede pactarse el salario integral?",
      answer:
        "Solo cuando el trabajador devenga un salario ordinario superior a 10 SMMLV. La estipulación debe constar por escrito y el trabajador recibe la liquidación definitiva de las prestaciones causadas hasta esa fecha.",
    },
    {
      question: "¿El salario integral reemplaza las horas extra?",
      answer:
        "El factor prestacional compensa de antemano los recargos por trabajo extraordinario, nocturno, dominical y festivo. Eso no elimina la jornada máxima legal ni las obligaciones de seguridad y salud en el trabajo.",
    },
    {
      question: "¿Esta calculadora sirve para un salario ordinario?",
      answer:
        "Sí. Si el salario ordinario no alcanza el umbral, la herramienta muestra el cálculo con una advertencia de que la modalidad no es aplicable. Para el detalle de prestaciones usa las calculadoras de prima, cesantías, intereses y vacaciones.",
    },
    {
      question: "¿Cómo se calculan los aportes a seguridad social con salario integral?",
      answer:
        "Las cotizaciones a seguridad social se calculan sobre el salario integral. Los aportes a SENA, ICBF y cajas de compensación se disminuyen en 30 %, pero no se exoneran (CST art. 132).",
    },
  ],
  sources: [
    {
      label: "Código Sustantivo del Trabajo",
      normativeRef:
        "Art. 132: formas y libertad de estipulación; salario integral, factor prestacional mínimo del 30 %, exclusión de vacaciones y disminución del 30 % en SENA, ICBF y cajas.",
    },
    {
      label: "Código Sustantivo del Trabajo",
      normativeRef: "Art. 133: jornal y sueldo; el sueldo se estipula por periodos mayores.",
    },
    {
      label: "Código Sustantivo del Trabajo",
      normativeRef: "Art. 204: prestaciones sociales.",
    },
    {
      label: "Parámetros legales del periodo",
      normativeRef:
        "Claves salario-integral-recargo, smmlv, prima-dias, cesantias-dias e intereses-cesantias verificadas en el repositorio de parámetros legales de CalculaCO.",
    },
  ],
  lastReviewedAt: "2026-12-03",
  related: ["salario-neto", "seguridad-social", "prima-de-servicios", "cesantias"],
};
