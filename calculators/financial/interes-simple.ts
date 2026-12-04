import Decimal from "decimal.js";
import { z } from "zod";

import { formatCop } from "@/lib/money";

import {
  type CalcResult,
  type CalcWarning,
  type CalculatorDefinition,
} from "../types";
import {
  DIAS_POR_ANIO,
  DIAS_POR_MES,
  MESES_POR_ANIO,
  factorDesdePorcentaje,
  pesosDesdeDecimal,
  resultadoNoCalculable,
} from "./shared";

/**
 * Interés simple: `I = C × i × t`.
 *
 * La tasa se ingresa como porcentaje en su propia unidad (anual, mensual o
 * diaria) y el tiempo se convierte a esa misma unidad antes de multiplicar:
 * - 1 año = 12 meses = 365 días (año civil).
 * - 1 mes = 30 días (convención financiera).
 *
 * No hay capitalización: los intereses no generan nuevos intereses. A
 * diferencia del interés compuesto, una tasa negativa sí es calculable aquí
 * (produce un interés negativo), pero se advierte al usuario.
 */

const tipoTasaSchema = z.enum(["anual", "mensual", "diaria"]);
const unidadTiempoSchema = z.enum(["anios", "meses", "dias"]);

const inputSchema = z.object({
  capital: z.coerce.number().finite().min(0).max(1_000_000_000_000),
  tasa: z.coerce.number().finite().min(-1_000).max(1_000),
  tipoTasa: tipoTasaSchema.default("anual"),
  tiempo: z.coerce.number().finite().min(0).max(1_000_000),
  unidadTiempo: unidadTiempoSchema.default("anios"),
});

type Input = z.infer<typeof inputSchema>;

/** Convierte el tiempo a la unidad en la que está expresada la tasa. */
function tiempoEnUnidadDeTasa(
  tiempo: number,
  unidad: z.infer<typeof unidadTiempoSchema>,
  tipoTasa: z.infer<typeof tipoTasaSchema>,
): Decimal {
  const t = new Decimal(tiempo);
  if (tipoTasa === "anual") {
    if (unidad === "anios") return t;
    if (unidad === "meses") return t.div(MESES_POR_ANIO);
    return t.div(DIAS_POR_ANIO);
  }
  if (tipoTasa === "mensual") {
    if (unidad === "anios") return t.mul(MESES_POR_ANIO);
    if (unidad === "meses") return t;
    return t.div(DIAS_POR_MES);
  }
  if (unidad === "anios") return t.mul(DIAS_POR_ANIO);
  if (unidad === "meses") return t.mul(DIAS_POR_MES);
  return t;
}

function calculate(input: Input): CalcResult {
  const warnings: CalcWarning[] = [];

  if (input.capital === 0) {
    return {
      headline: [
        {
          label: "Interés generado",
          value: 0,
          format: "currency",
          emphasis: "primary",
        },
      ],
      breakdown: [],
      notes: [],
      warnings: [
        {
          message:
            "El capital es cero: no hay base para calcular intereses. Ingresa un capital mayor que cero.",
          severity: "info",
        },
      ],
    };
  }

  if (input.tiempo === 0) {
    warnings.push({
      message:
        "El tiempo es cero: no se generan intereses. Ingresa un plazo mayor que cero.",
      severity: "info",
    });
  }

  if (input.tasa < 0) {
    warnings.push({
      message:
        "La tasa es negativa: el interés resultante será negativo (pérdida sobre el capital). Revisa si es lo que quieres simular.",
      severity: "warning",
    });
  }

  const factor = factorDesdePorcentaje(input.tasa);
  const tiempo = tiempoEnUnidadDeTasa(input.tiempo, input.unidadTiempo, input.tipoTasa);
  const interesExacto = new Decimal(input.capital).mul(factor).mul(tiempo);

  if (!interesExacto.isFinite()) {
    return resultadoNoCalculable(
      "La combinación de capital, tasa y tiempo no produce un interés finito. Revisa los valores.",
    );
  }

  const interes = pesosDesdeDecimal(interesExacto);
  const capitalFinal = pesosDesdeDecimal(new Decimal(input.capital)) + interes;
  const tiempoEquivalenteAnios = tiempoEnUnidadDeTasa(
    input.tiempo,
    input.unidadTiempo,
    "anual",
  );

  const notas = [
    "El interés simple no capitaliza: los intereses de cada periodo no generan nuevos intereses.",
    "Para convertir el tiempo se usa 1 año = 12 meses = 365 días y 1 mes = 30 días.",
    "El interés se redondea HALF_UP al peso; el capital final es la suma del capital más el interés redondeado.",
  ];

  return {
    headline: [
      {
        label: "Interés generado",
        value: interes,
        format: "currency",
        emphasis: input.tasa < 0 ? "warning" : "primary",
      },
      {
        label: "Capital final",
        value: capitalFinal,
        format: "currency",
        emphasis: "neutral",
      },
    ],
    breakdown: [
      { label: "Capital inicial", value: input.capital, format: "currency" },
      {
        label: "Tasa aplicada",
        value: input.tasa,
        format: "percent",
        note:
          input.tipoTasa === "anual"
            ? "Tasa anual simple"
            : input.tipoTasa === "mensual"
              ? "Tasa mensual simple"
              : "Tasa diaria simple",
      },
      {
        label: "Tiempo en la unidad de la tasa",
        value: Number(tiempo.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toNumber()),
        format: "number",
        note:
          input.tipoTasa === "anual"
            ? "años"
            : input.tipoTasa === "mensual"
              ? "meses"
              : "días",
      },
      {
        label: "Tiempo equivalente",
        value: Number(
          tiempoEquivalenteAnios.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toNumber(),
        ),
        format: "number",
        note: "años",
      },
      { label: "Interés", value: interes, format: "currency" },
      {
        label: "Capital final",
        value: capitalFinal,
        format: "currency",
        total: true,
      },
    ],
    notes: notas,
    warnings,
    summary: `Capital ${formatCop(input.capital)} × ${input.tasa} % × ${input.tiempo} ${input.unidadTiempo === "anios" ? "años" : input.unidadTiempo === "meses" ? "meses" : "días"} = interés ${formatCop(interes)}; capital final ${formatCop(capitalFinal)}.`,
  };
}

export const interesSimpleCalculator: CalculatorDefinition<Input> = {
  slug: "interes-simple",
  category: "financiera",
  name: "Calculadora de interés simple",
  shortDescription:
    "Calcula el interés simple de un capital con tasas anuales, mensuales o diarias.",
  intro:
    "El interés simple se calcula siempre sobre el capital inicial: los intereses no se reinvierten. Ingresa el capital, la tasa y el tiempo para conocer cuánto interés se genera y cuál será el capital final, con conversión automática entre años, meses y días.",
  heading: "Calculadora de interés simple",
  icon: "Percent",
  engineKey: "simple-interest",
  fields: [
    {
      name: "capital",
      label: "Capital inicial",
      type: "currency",
      required: true,
      defaultValue: 1000000,
      placeholder: "1.000.000",
      help: "Monto sobre el que se calculan los intereses.",
    },
    {
      name: "tasa",
      label: "Tasa de interés",
      type: "percent",
      required: true,
      defaultValue: 12,
      min: -1000,
      max: 1000,
      step: 0.01,
      help: "Se interpreta según la unidad de la tasa (anual, mensual o diaria).",
    },
    {
      name: "tipoTasa",
      label: "Unidad de la tasa",
      type: "select",
      required: true,
      defaultValue: "anual",
      options: [
        { value: "anual", label: "Anual" },
        { value: "mensual", label: "Mensual" },
        { value: "diaria", label: "Diaria" },
      ],
    },
    {
      name: "tiempo",
      label: "Tiempo",
      type: "number",
      required: true,
      defaultValue: 2,
      min: 0,
      step: 0.01,
      help: "Duración de la operación en la unidad que elijas abajo.",
    },
    {
      name: "unidadTiempo",
      label: "Unidad del tiempo",
      type: "select",
      required: true,
      defaultValue: "anios",
      options: [
        { value: "anios", label: "Años" },
        { value: "meses", label: "Meses" },
        { value: "dias", label: "Días" },
      ],
    },
  ],
  schema: inputSchema,
  params: [],
  calculate,
  formulas: [
    {
      title: "Interés simple",
      expression: "I = C × i × t",
      explanation:
        "C es el capital, i la tasa en decimal y t el tiempo expresado en la misma unidad de la tasa.",
    },
    {
      title: "Capital final",
      expression: "F = C + I",
      explanation: "Se suma el interés generado al capital inicial.",
    },
    {
      title: "Conversión de tiempo",
      expression: "t_años = t_meses ÷ 12;  t_días ÷ 365;  1 mes = 30 días",
      explanation:
        "El tiempo se lleva a la unidad de la tasa antes de multiplicar.",
    },
  ],
  examples: [
    {
      title: "1.000.000 al 12 % anual durante 2 años",
      inputs: { capital: 1000000, tasa: 12, tipoTasa: "anual", tiempo: 2, unidadTiempo: "anios" },
      result: "Interés: $240.000 · Capital final: $1.240.000",
      explanation: "1.000.000 × 0,12 × 2 = 240.000.",
    },
    {
      title: "500.000 al 1 % mensual durante 6 meses",
      inputs: { capital: 500000, tasa: 1, tipoTasa: "mensual", tiempo: 6, unidadTiempo: "meses" },
      result: "Interés: $30.000 · Capital final: $530.000",
      explanation: "500.000 × 0,01 × 6 = 30.000.",
    },
    {
      title: "1.000.000 al 12 % anual durante 180 días",
      inputs: { capital: 1000000, tasa: 12, tipoTasa: "anual", tiempo: 180, unidadTiempo: "dias" },
      result: "Interés: $59.178 · Capital final: $1.059.178",
      explanation: "1.000.000 × 0,12 × (180 ÷ 365) = 59.178,08, redondeado al peso.",
    },
  ],
  faqs: [
    {
      question: "¿Cuál es la diferencia entre interés simple y compuesto?",
      answer:
        "En el interés simple los intereses se calculan siempre sobre el capital inicial. En el compuesto los intereses se suman al capital y también generan intereses, por eso el monto crece más rápido.",
    },
    {
      question: "¿Cómo se convierte el tiempo si la tasa es diaria?",
      answer:
        "Se usa 1 mes = 30 días y 1 año = 365 días: un plazo de 2 meses equivale a 60 días. Así el tiempo queda en la misma unidad de la tasa antes de multiplicar.",
    },
    {
      question: "¿El resultado incluye retenciones o impuestos?",
      answer:
        "No. La calculadora muestra únicamente el interés matemático. Los rendimientos financieros en Colombia pueden tener retención en la fuente, que se aplica aparte.",
    },
    {
      question: "¿Puedo usar una tasa negativa?",
      answer:
        "Sí, matemáticamente el interés simple admite tasas negativas y el resultado será una pérdida. La herramienta te advierte que estás simulando un interés negativo.",
    },
    {
      question: "¿Es lo mismo 12 % anual que 1 % mensual?",
      answer:
        "En interés simple, sí: 1 % mensual × 12 meses = 12 % anual, porque no hay capitalización. En interés compuesto las tasas equivalentes no son una simple multiplicación.",
    },
  ],
  sources: [
    {
      label: "Matemática financiera: interés simple",
      normativeRef:
        "Fórmula I = C × i × t. No aplica normativa colombiana específica.",
    },
    {
      label: "Superintendencia Financiera de Colombia",
      normativeRef:
        "Referencia conceptual sobre tasas de interés y operaciones de crédito.",
    },
  ],
  lastReviewedAt: "2026-12-03",
  related: ["interes-compuesto", "ahorro", "conversor-de-tasas", "porcentajes"],
};
