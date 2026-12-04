import { z } from "zod";

import { compareCivil, diffDays, diffMonthsAndDays, isoToCivil } from "@/lib/dates";
import { formatCop, roundPeso, roundTo } from "@/lib/money";

import {
  type CalcContext,
  type CalcResult,
  type CalculatorDefinition,
  type ParamRequirement,
} from "../types";
import {
  blockedIfMissing,
  civilDateSchema,
  PAYROLL_MONTH_DAYS,
  proportionalAmount,
} from "./b-shared";

/**
 * Calculadora de indemnización por despido sin justa causa (Colombia).
 *
 * Código Sustantivo del Trabajo, art. 64 (modificado por la Ley 789 de 2002,
 * art. 28):
 * - Contrato a término indefinido:
 *   · salario inferior a 10 SMMLV: 30 días por el primer año y 20 días por cada
 *     año siguiente, proporcionalmente por fracción;
 *   · salario igual o superior a 10 SMMLV: 20 días por el primer año y 15 días
 *     por cada año siguiente, proporcionalmente por fracción.
 * - Contrato a término fijo: valor de los salarios correspondientes al tiempo
 *   que faltaba para cumplir el plazo pactado. Esta calculadora aplica la regla
 *   legal y NO la simplificación de «15 días por año»: requiere la fecha de
 *   terminación pactada.
 *
 * No incluye salarios, prestaciones sociales ni otros conceptos adeudados; la
 * indemnización es independiente de la liquidación final.
 */

const TIPOS_CONTRATO = ["indefinido", "termino-fijo"] as const;
const TABLA_SMMLV = 10;

const PARAMS: ParamRequirement[] = [
  { key: "smmlv", label: "Salario mínimo mensual legal vigente (SMMLV)", required: true },
];

const inputSchema = z.object({
  tipoContrato: z.enum(TIPOS_CONTRATO),
  salarioMensual: z.coerce.number().finite().min(0).max(1_000_000_000_000),
  fechaIngreso: civilDateSchema,
  fechaTerminacion: civilDateSchema,
  fechaFinContrato: civilDateSchema.optional(),
});

type Input = z.infer<typeof inputSchema>;

function textoDuracion(anios: number, meses: number, dias: number): string {
  const partes: string[] = [];
  if (anios > 0) partes.push(`${anios} ${anios === 1 ? "año" : "años"}`);
  if (meses > 0) partes.push(`${meses} ${meses === 1 ? "mes" : "meses"}`);
  if (dias > 0) partes.push(`${dias} ${dias === 1 ? "día" : "días"}`);
  return partes.length > 0 ? partes.join(", ") : "0 días";
}

function calculate(input: Input, context: CalcContext): CalcResult {
  const blocked = blockedIfMissing(context, PARAMS);
  if (blocked) return blocked;

  const smmlv = context.valueOf("smmlv");

  const warnings: CalcResult["warnings"] = [];
  const notes: string[] = [];
  const ingreso = isoToCivil(input.fechaIngreso);
  const terminacion = isoToCivil(input.fechaTerminacion);

  if (compareCivil(terminacion, ingreso) < 0) {
    return {
      headline: [],
      breakdown: [],
      notes: [],
      warnings: [
        {
          message:
            "La fecha de terminación es anterior a la fecha de ingreso. Revisa las fechas para liquidar la indemnización.",
          severity: "danger",
        },
      ],
    };
  }

  const { months, days } = diffMonthsAndDays(ingreso, terminacion);
  if (months === 0 && days === 0) {
    return {
      headline: [],
      breakdown: [],
      notes: [],
      warnings: [
        {
          message:
            "Las fechas de ingreso y terminación son iguales: no hay tiempo de servicio que liquidar.",
          severity: "danger",
        },
      ],
    };
  }

  const anios = Math.floor(months / 12);
  const mesesResto = months % 12;
  const tiempoServicio = textoDuracion(anios, mesesResto, days);
  const valorDia = roundPeso(input.salarioMensual / PAYROLL_MONTH_DAYS);

  warnings.push({
    message:
      "Esta indemnización no incluye salarios, prestaciones sociales, vacaciones ni otros conceptos adeudados. Es independiente de la liquidación final del contrato.",
    severity: "warning",
  });

  notes.push(
    "Redondeo: los días de indemnización se calculan con aritmética decimal y el valor se redondea al peso con HALF_UP. La fracción de año se calcula como meses ÷ 12 + días ÷ 360.",
  );

  if (input.tipoContrato === "termino-fijo") {
    if (!input.fechaFinContrato) {
      return {
        headline: [],
        breakdown: [],
        notes: [
          "En el contrato a término fijo la indemnización equivale a los salarios del tiempo que faltaba para cumplir el plazo pactado (CST art. 64). Sin la fecha de terminación pactada no es posible determinarla.",
        ],
        warnings: [
          {
            message:
              "Falta la fecha de terminación pactada del contrato. Para un contrato a término fijo la indemnización depende del tiempo que faltaba para cumplir el plazo; la calculadora no estima ese valor.",
            severity: "danger",
          },
        ],
      };
    }

    const fin = isoToCivil(input.fechaFinContrato);
    const diasFaltantes = Math.max(0, diffDays(terminacion, fin));
    const valor = proportionalAmount(input.salarioMensual, 100, diasFaltantes);

    warnings.push({
      message:
        "En el contrato a término fijo la indemnización corresponde al valor de los salarios del tiempo que faltaba para cumplir el plazo pactado (CST art. 64); no se aplica la tabla de días por año del contrato indefinido.",
      severity: "info",
    });

    if (diasFaltantes === 0) {
      warnings.push({
        message:
          "El plazo pactado ya había vencido a la fecha de terminación: no hay salarios pendientes de ese plazo que indemnizar.",
        severity: "info",
      });
    }

    notes.push(
      "El salario base debe documentarse con el promedio devengado en el último año. Si el salario es variable, usa el promedio y conserva el soporte para la liquidación.",
    );
    notes.push(
      "La regla de «15 días por año» que suele citarse NO corresponde al contrato a término fijo bajo el artículo 64 vigente: en el término fijo se pagan los salarios del tiempo faltante. El mínimo de 15 días aplica al contrato por obra o labor, que esta calculadora no modela.",
    );

    return {
      headline: [
        {
          label: "Indemnización por despido",
          value: valor,
          format: "currency",
          emphasis: "primary",
        },
        {
          label: "Días de indemnización",
          value: diasFaltantes,
          format: "days",
        },
        {
          label: "Tiempo de servicio",
          value: tiempoServicio,
          format: "text",
        },
      ],
      breakdown: [
        { label: "Salario mensual", value: input.salarioMensual, format: "currency" },
        { label: "Tiempo de servicio", value: tiempoServicio, format: "text" },
        { label: "Valor del día", value: valorDia, format: "currency" },
        {
          label: "Días faltantes del contrato",
          value: diasFaltantes,
          format: "days",
        },
        {
          label: "Valor de los salarios faltantes",
          value: valor,
          format: "currency",
          total: true,
        },
        { label: "Indemnización", value: valor, format: "currency", total: true },
      ],
      notes,
      warnings,
      summary: `Contrato a término fijo: ${diasFaltantes} días faltantes × ${formatCop(valorDia)} = indemnización ${formatCop(valor)}.`,
    };
  }

  const sobreUmbral = input.salarioMensual >= roundPeso(smmlv * TABLA_SMMLV);
  const diasBase = sobreUmbral ? 20 : 30;
  const diasAdicionales = sobreUmbral ? 15 : 20;
  const aniosServicio = months / 12 + days / 360;

  const diasIndemnizacion =
    aniosServicio <= 1 ? diasBase : diasBase + diasAdicionales * (aniosServicio - 1);
  const diasMostrados = roundTo(diasIndemnizacion, 2);
  const valor = proportionalAmount(input.salarioMensual, 100, diasIndemnizacion);

  if (sobreUmbral) {
    warnings.push({
      message:
        "El salario es igual o superior a 10 SMMLV: se aplica la tabla del artículo 64 del CST para ese rango (20 días por el primer año y 15 días por cada año siguiente).",
      severity: "info",
    });
  }

  const tablaAplicada = sobreUmbral
    ? "Salario igual o superior a 10 SMMLV: 20 días por el primer año + 15 días por año siguiente"
    : "Salario inferior a 10 SMMLV: 30 días por el primer año + 20 días por año siguiente";
  const diasAdicionalesCalculados = roundTo(
    aniosServicio <= 1 ? 0 : diasAdicionales * (aniosServicio - 1),
    2,
  );

  notes.push(
    "El tope de 10 SMMLV define la tabla aplicable, no un límite del valor de la indemnización. El salario base debe documentarse con el promedio del último año; si es variable, usa el promedio y conserva los soportes.",
  );
  notes.push(
    "El auxilio de transporte y los pagos que no constituyen salario no forman parte de la base de la indemnización.",
  );

  return {
    headline: [
      {
        label: "Indemnización por despido",
        value: valor,
        format: "currency",
        emphasis: "primary",
        hint: `${diasMostrados} días de salario`,
      },
      {
        label: "Días de indemnización",
        value: diasMostrados,
        format: "days",
      },
      {
        label: "Tiempo de servicio",
        value: tiempoServicio,
        format: "text",
      },
    ],
    breakdown: [
      { label: "Salario mensual", value: input.salarioMensual, format: "currency" },
      { label: "Tiempo de servicio", value: tiempoServicio, format: "text" },
      { label: "Tabla aplicada", value: tablaAplicada, format: "text" },
      { label: "Días por el primer año", value: diasBase, format: "days" },
      {
        label: "Días adicionales por años siguientes",
        value: diasAdicionalesCalculados,
        format: "days",
      },
      { label: "Total días de indemnización", value: diasMostrados, format: "days" },
      { label: "Valor del día", value: valorDia, format: "currency" },
      { label: "Indemnización", value: valor, format: "currency", total: true },
    ],
    notes,
    warnings,
    summary: `Contrato indefinido: ${tiempoServicio} de servicio → ${diasMostrados} días × ${formatCop(valorDia)} = indemnización ${formatCop(valor)}.`,
  };
}

export const dismissalSeveranceCalculator: CalculatorDefinition<Input> = {
  slug: "indemnizacion-por-despido",
  category: "laboral",
  name: "Calculadora de indemnización por despido",
  shortDescription:
    "Calcula la indemnización por despido sin justa causa en contratos indefinidos y a término fijo.",
  intro:
    "Calcula la indemnización por terminación unilateral del contrato sin justa causa comprobada. Para el contrato indefinido aplica la tabla de días por año según el salario sea inferior o igual/superior a 10 SMMLV; para el contrato a término fijo liquida los salarios del tiempo que faltaba para cumplir el plazo pactado, conforme al artículo 64 del Código Sustantivo del Trabajo.",
  heading: "Indemnización por despido sin justa causa en Colombia",
  icon: "FileX2",
  engineKey: "dismissal-severance",
  fields: [
    {
      name: "tipoContrato",
      label: "Tipo de contrato",
      type: "select",
      required: true,
      defaultValue: "indefinido",
      options: [
        { value: "indefinido", label: "Término indefinido" },
        { value: "termino-fijo", label: "Término fijo" },
      ],
    },
    {
      name: "salarioMensual",
      label: "Salario mensual base",
      type: "currency",
      required: true,
      defaultValue: 3000000,
      placeholder: "3.000.000",
      help: "Salario mensual promedio documentado. No incluyas pagos que no constituyen salario.",
    },
    {
      name: "fechaIngreso",
      label: "Fecha de ingreso",
      type: "date",
      required: true,
    },
    {
      name: "fechaTerminacion",
      label: "Fecha de terminación",
      type: "date",
      required: true,
    },
    {
      name: "fechaFinContrato",
      label: "Fecha de terminación pactada",
      type: "date",
      advanced: true,
      help: "Solo para contrato a término fijo: la fecha en que terminaba el plazo pactado.",
    },
  ],
  schema: inputSchema,
  params: PARAMS,
  calculate,
  formulas: [
    {
      title: "Contrato indefinido — salario inferior a 10 SMMLV",
      expression:
        "días = 30 + 20 × (años de servicio − 1), proporcional por fracción de año",
      explanation:
        "Treinta días por el primer año y veinte días adicionales por cada año siguiente o fracción (CST art. 64, literal a).",
    },
    {
      title: "Contrato indefinido — salario igual o superior a 10 SMMLV",
      expression:
        "días = 20 + 15 × (años de servicio − 1), proporcional por fracción de año",
      explanation:
        "Veinte días por el primer año y quince días adicionales por cada año siguiente o fracción (CST art. 64, literal b).",
    },
    {
      title: "Contrato a término fijo",
      expression: "indemnización = salario ÷ 30 × días que faltaban para cumplir el plazo",
      explanation:
        "El CST ordena pagar el valor de los salarios correspondientes al tiempo que faltaba para cumplir el plazo pactado; no aplica la tabla de días por año.",
    },
    {
      title: "Valor de la indemnización",
      expression: "indemnización = salario mensual ÷ 30 × días de indemnización",
      explanation:
        "Se usa el salario mensual documentado y el mes comercial de 30 días; el resultado se redondea al peso con HALF_UP.",
    },
  ],
  examples: [
    {
      title: "Contrato indefinido, 3 años y 6 meses, salario de 3.000.000",
      inputs: {
        tipoContrato: "indefinido",
        salarioMensual: 3000000,
        fechaIngreso: "2022-06-01",
        fechaTerminacion: "2025-12-01",
      },
      result: "80 días de indemnización = 8.000.000",
      explanation:
        "30 días del primer año + 20 × 2,5 años = 80 días; 3.000.000 ÷ 30 × 80 = 8.000.000.",
    },
    {
      title: "Contrato indefinido por 6 meses, salario de 3.000.000",
      inputs: {
        tipoContrato: "indefinido",
        salarioMensual: 3000000,
        fechaIngreso: "2026-01-01",
        fechaTerminacion: "2026-07-01",
      },
      result: "30 días de indemnización = 3.000.000",
      explanation:
        "Si el tiempo de servicio no supera un año, se pagan los 30 días básicos del literal a del artículo 64.",
    },
    {
      title: "Contrato indefinido con salario de 20.000.000, 3 años y 6 meses",
      inputs: {
        tipoContrato: "indefinido",
        salarioMensual: 20000000,
        fechaIngreso: "2022-06-01",
        fechaTerminacion: "2025-12-01",
      },
      result: "57,5 días de indemnización = 38.333.333",
      explanation:
        "Por devengar 10 SMMLV o más: 20 días del primer año + 15 × 2,5 años = 57,5 días; 20.000.000 ÷ 30 × 57,5 = 38.333.333.",
    },
    {
      title: "Contrato a término fijo con 183 días faltantes",
      inputs: {
        tipoContrato: "termino-fijo",
        salarioMensual: 3000000,
        fechaIngreso: "2026-01-01",
        fechaTerminacion: "2026-07-01",
        fechaFinContrato: "2026-12-31",
      },
      result: "183 días = 18.300.000",
      explanation:
        "Se pagan los salarios del tiempo que faltaba para cumplir el plazo: 3.000.000 ÷ 30 × 183 = 18.300.000.",
    },
  ],
  faqs: [
    {
      question: "¿Cuántos días de indemnización corresponden por año?",
      answer:
        "En el contrato indefinido: 30 días por el primer año y 20 por cada año siguiente si el salario es inferior a 10 SMMLV; 20 días por el primer año y 15 por cada año siguiente si el salario es igual o superior a 10 SMMLV. Las fracciones de año se pagan proporcionalmente.",
    },
    {
      question: "¿Cómo se calcula la indemnización en un contrato a término fijo?",
      answer:
        "Se pagan los salarios correspondientes al tiempo que faltaba para cumplir el plazo pactado (CST art. 64). Por eso se necesita la fecha de terminación pactada del contrato. No se aplica la tabla de 30/20 días por año, propia del contrato indefinido.",
    },
    {
      question: "¿Qué salario se usa como base?",
      answer:
        "El salario mensual documentado, idealmente el promedio devengado en el último año si es variable. No se incluyen pagos que no constituyen salario, como el auxilio de transporte cuando no lo es. El tope de 10 SMMLV solo define la tabla aplicable.",
    },
    {
      question: "¿La indemnización incluye salarios y prestaciones pendientes?",
      answer:
        "No. La indemnización por despido es independiente de la liquidación final. Los salarios, prestaciones sociales, vacaciones y demás conceptos adeudados se liquidan aparte.",
    },
    {
      question: "¿Aplica si el despido tuvo justa causa?",
      answer:
        "No. Esta calculadora liquida la indemnización por terminación unilateral sin justa causa comprobada. Si existió justa causa, no hay indemnización por este concepto.",
    },
    {
      question: "¿Qué pasa si falta el SMMLV del periodo?",
      answer:
        "El cálculo se bloquea. El SMMLV define qué tabla del artículo 64 se aplica, así que la calculadora no supone su valor: lo toma del repositorio de parámetros legales verificados.",
    },
  ],
  sources: [
    {
      label: "Código Sustantivo del Trabajo",
      normativeRef:
        "Art. 64: indemnización por terminación unilateral del contrato sin justa causa; tablas para contrato indefinido y regla del contrato a término fijo.",
    },
    {
      label: "Ley 789 de 2002",
      normativeRef:
        "Art. 28: modificación del régimen de indemnización por despido sin justa causa del artículo 64 del CST.",
    },
    {
      label: "Parámetros legales del periodo",
      normativeRef:
        "Clave smmlv verificada en el repositorio de parámetros legales de CalculaCO.",
    },
  ],
  lastReviewedAt: "2026-12-03",
  related: ["salario-neto", "salario-integral", "liquidacion-laboral", "seguridad-social"],
};
