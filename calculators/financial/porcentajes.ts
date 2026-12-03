import { z } from "zod";

import { formatNumber, formatNumber2 } from "@/lib/format";

import type { CalcResult, CalculatorDefinition, CalcContext } from "../types";

/**
 * Calculadora de porcentajes (implementación de referencia del contrato).
 *
 * Modos:
 * - `porcentaje-de`:      X % de Y
 * - `que-porcentaje`:     qué porcentaje es X de Y
 * - `variacion`:          variación porcentual entre dos valores
 * - `aplicar-variacion`:  aplicar un aumento/descuento porcentual
 */

const modeSchema = z.enum([
  "porcentaje-de",
  "que-porcentaje",
  "variacion",
  "aplicar-variacion",
]);

const inputSchema = z.object({
  mode: modeSchema,
  a: z.coerce.number().finite().min(-1_000_000_000_000).max(1_000_000_000_000),
  b: z.coerce.number().finite().min(-1_000_000_000_000).max(1_000_000_000_000),
});

type Input = z.infer<typeof inputSchema>;

const MODE_LABELS: Record<z.infer<typeof modeSchema>, string> = {
  "porcentaje-de": "Porcentaje de un valor (X % de Y)",
  "que-porcentaje": "Qué porcentaje representa (X de Y)",
  variacion: "Variación porcentual entre dos valores",
  "aplicar-variacion": "Aplicar aumento o descuento",
};

function calculate(input: Input, _context: CalcContext): CalcResult {
  const { mode, a, b } = input;
  const notes: string[] = [
    "Los porcentajes se calculan con aritmética decimal y se muestran con dos decimales como máximo.",
  ];
  const warnings: CalcResult["warnings"] = [];

  if (mode === "porcentaje-de") {
    const result = (b * a) / 100;
    return {
      headline: [
        {
          label: `${formatNumber(a, 2)} % de ${formatNumber(b, 0)}`,
          value: result,
          format: "number",
          emphasis: "primary",
        },
      ],
      breakdown: [
        { label: "Porcentaje aplicado", value: a, format: "percent" },
        { label: "Valor base", value: b, format: "number" },
        { label: "Resultado", value: result, format: "number", total: true },
      ],
      notes,
      warnings,
      summary: `${formatNumber(a, 2)} % de ${formatNumber(b, 2)} = ${formatNumber2(result)}`,
    };
  }

  if (mode === "que-porcentaje") {
    if (b === 0) {
      return {
        headline: [],
        breakdown: [],
        notes,
        warnings: [
          {
            message:
              "El total no puede ser cero: no es posible calcular qué porcentaje representa un valor respecto a cero.",
            severity: "danger",
          },
        ],
      };
    }
    const result = (a / b) * 100;
    return {
      headline: [
        {
          label: `${formatNumber(a, 2)} es el ${formatNumber(result, 2)} % de ${formatNumber(b, 2)}`,
          value: result,
          format: "percent",
          emphasis: "primary",
        },
      ],
      breakdown: [
        { label: "Parte", value: a, format: "number" },
        { label: "Total", value: b, format: "number" },
        { label: "Porcentaje", value: result, format: "percent", total: true },
      ],
      notes,
      warnings,
      summary: `${formatNumber(a, 2)} ÷ ${formatNumber(b, 2)} × 100 = ${formatNumber(result, 2)} %`,
    };
  }

  if (mode === "variacion") {
    if (a === 0) {
      return {
        headline: [],
        breakdown: [],
        notes,
        warnings: [
          {
            message:
              "El valor inicial no puede ser cero: una variación porcentual sobre cero no está definida.",
            severity: "danger",
          },
        ],
      };
    }
    const result = ((b - a) / Math.abs(a)) * 100;
    const delta = b - a;
    return {
      headline: [
        {
          label: result >= 0 ? "Variación positiva" : "Variación negativa",
          value: result,
          format: "percent",
          emphasis: result >= 0 ? "positive" : "warning",
          hint: `${formatNumber(delta, 2)} de diferencia`,
        },
      ],
      breakdown: [
        { label: "Valor inicial", value: a, format: "number" },
        { label: "Valor final", value: b, format: "number" },
        { label: "Diferencia absoluta", value: delta, format: "number" },
        { label: "Variación porcentual", value: result, format: "percent", total: true },
      ],
      notes,
      warnings,
      summary: `De ${formatNumber(a, 2)} a ${formatNumber(b, 2)} → ${formatNumber(result, 2)} %`,
    };
  }

  const result = b * (1 + a / 100);
  return {
    headline: [
      {
        label:
          a >= 0
            ? `Valor con aumento del ${formatNumber(a, 2)} %`
            : `Valor con descuento del ${formatNumber(Math.abs(a), 2)} %`,
        value: result,
        format: "number",
        emphasis: a >= 0 ? "positive" : "warning",
      },
    ],
    breakdown: [
      { label: "Valor base", value: b, format: "number" },
      { label: "Variación aplicada", value: a, format: "percent" },
      { label: "Ajuste", value: result - b, format: "number" },
      { label: "Valor final", value: result, format: "number", total: true },
    ],
    notes,
    warnings,
    summary: `${formatNumber(b, 2)} ${a >= 0 ? "+" : "−"} ${formatNumber(Math.abs(a), 2)} % = ${formatNumber2(result)}`,
  };
}

export const porcentajesCalculator: CalculatorDefinition<Input> = {
  slug: "porcentajes",
  category: "financiera",
  name: "Calculadora de porcentajes",
  shortDescription:
    "Calcula porcentajes, qué porcentaje representa un valor y variaciones porcentuales.",
  intro:
    "Resuelve los cuatro cálculos de porcentaje más frecuentes en una sola herramienta: cuánto es un porcentaje de una cifra, qué porcentaje representa un valor sobre un total, la variación porcentual entre dos valores y la aplicación de un aumento o descuento.",
  heading: "Calculadora de porcentajes en Colombia",
  icon: "Percent",
  engineKey: "percentages",
  fields: [
    {
      name: "mode",
      label: "¿Qué necesitas calcular?",
      type: "select",
      required: true,
      defaultValue: "porcentaje-de",
      options: Object.entries(MODE_LABELS).map(([value, label]) => ({ value, label })),
    },
    {
      name: "a",
      label: "Primer valor",
      type: "number",
      required: true,
      defaultValue: 20,
      help: "Porcentaje, parte o valor inicial según el cálculo elegido.",
    },
    {
      name: "b",
      label: "Segundo valor",
      type: "number",
      required: true,
      defaultValue: 150000,
      help: "Valor base, total o valor final según el cálculo elegido.",
    },
  ],
  schema: inputSchema,
  params: [],
  calculate,
  formulas: [
    {
      title: "Porcentaje de un valor",
      expression: "resultado = base × porcentaje ÷ 100",
      explanation:
        "Se multiplica el valor base por el porcentaje y se divide entre 100.",
    },
    {
      title: "Porcentaje que representa",
      expression: "porcentaje = parte ÷ total × 100",
      explanation:
        "Relaciona una parte con el total y la expresa en porcentaje.",
    },
    {
      title: "Variación porcentual",
      expression: "variación = (valor_final − valor_inicial) ÷ |valor_inicial| × 100",
      explanation:
        "Mide el cambio relativo entre dos valores usando el valor absoluto del inicial como base.",
    },
    {
      title: "Aplicar variación",
      expression: "valor_final = base × (1 + variación ÷ 100)",
      explanation:
        "Un porcentaje negativo actúa como descuento; uno positivo, como aumento.",
    },
  ],
  examples: [
    {
      title: "¿Cuánto es el 20 % de 150.000?",
      inputs: { mode: "porcentaje-de", a: 20, b: 150000 },
      result: "30.000",
      explanation: "150.000 × 20 ÷ 100 = 30.000.",
    },
    {
      title: "¿Qué porcentaje es 45 de 180?",
      inputs: { mode: "que-porcentaje", a: 45, b: 180 },
      result: "25 %",
      explanation: "45 ÷ 180 × 100 = 25 %.",
    },
    {
      title: "Variación de 80.000 a 100.000",
      inputs: { mode: "variacion", a: 80000, b: 100000 },
      result: "25 %",
      explanation: "(100.000 − 80.000) ÷ 80.000 × 100 = 25 %.",
    },
  ],
  faqs: [
    {
      question: "¿La calculadora sirve para descuentos?",
      answer:
        "Sí. Usa el modo «Aplicar aumento o descuento» con un porcentaje negativo (por ejemplo, −15) para obtener el valor con descuento.",
    },
    {
      question: "¿Cómo se calcula la variación porcentual?",
      answer:
        "Se divide la diferencia entre el valor final y el inicial entre el valor absoluto del inicial, y se multiplica por 100. Un resultado negativo indica una disminución.",
    },
    {
      question: "¿Por qué el valor inicial no puede ser cero en la variación?",
      answer:
        "Porque la variación porcentual divide entre el valor inicial: si es cero, la operación no está definida matemáticamente.",
    },
    {
      question: "¿Cuántos decimales se muestran?",
      answer:
        "Hasta dos decimales en los resultados, calculados internamente con aritmética decimal para evitar errores de redondeo.",
    },
  ],
  sources: [
    {
      label: "Aritmética porcentual básica (sin valores normativos)",
      normativeRef: "No aplica normativa colombiana: es una operación matemática.",
    },
  ],
  lastReviewedAt: "2026-12-03",
  related: ["regla-de-tres", "interes-simple", "descuentos", "iva"],
};
