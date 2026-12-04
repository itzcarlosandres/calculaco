import { z } from "zod";

import { formatNumber } from "@/lib/format";

import type { CalcResult, CalculatorDefinition } from "../types";

/**
 * Regla de tres directa e inversa.
 *
 * - Directa: si A es a B como C es a X, entonces X = B × C ÷ A.
 * - Inversa: si A es a B cuando C es a X con proporcionalidad inversa,
 *   entonces X = A × B ÷ C.
 *
 * Toda división se valida: nunca se devuelve NaN ni Infinity.
 */

const tipoSchema = z.enum(["directa", "inversa"]);

const inputSchema = z.object({
  tipo: tipoSchema,
  a: z.coerce.number().finite().min(-1_000_000_000_000).max(1_000_000_000_000),
  b: z.coerce.number().finite().min(-1_000_000_000_000).max(1_000_000_000_000),
  c: z.coerce.number().finite().min(-1_000_000_000_000).max(1_000_000_000_000),
});

type Input = z.infer<typeof inputSchema>;
export type RuleOfThreeMode = z.infer<typeof tipoSchema>;

export type RuleOfThreeOutcome =
  | { ok: true; value: number; divisor: number; expression: string }
  | { ok: false; message: string };

/** Resuelve la incógnita sin devolver nunca NaN o Infinity. */
export function solveRuleOfThree(
  mode: RuleOfThreeMode,
  a: number,
  b: number,
  c: number,
): RuleOfThreeOutcome {
  if (mode === "directa") {
    if (a === 0) {
      return {
        ok: false,
        message:
          "En la regla de tres directa, el valor A no puede ser cero: la incógnita se obtiene dividiendo entre A.",
      };
    }
    const value = (b * c) / a;
    if (!Number.isFinite(value)) {
      return {
        ok: false,
        message: "El resultado no es un número finito; revisa los valores ingresados.",
      };
    }
    return {
      ok: true,
      value,
      divisor: a,
      expression: `X = (${b} × ${c}) ÷ ${a}`,
    };
  }

  if (c === 0) {
    return {
      ok: false,
      message:
        "En la regla de tres inversa, el valor C no puede ser cero: la incógnita se obtiene dividiendo entre C.",
    };
  }

  const value = (a * b) / c;
  if (!Number.isFinite(value)) {
    return {
      ok: false,
      message: "El resultado no es un número finito; revisa los valores ingresados.",
    };
  }

  return {
    ok: true,
    value,
    divisor: c,
    expression: `X = (${a} × ${b}) ÷ ${c}`,
  };
}

function calculate(input: Input): CalcResult {
  const { tipo, a, b, c } = input;
  const notes = [
    tipo === "directa"
      ? "Regla de tres directa: las magnitudes crecen o disminuyen en la misma proporción (A es a B como C es a X)."
      : "Regla de tres inversa: cuando una magnitud aumenta, la otra disminuye en la misma proporción (A × B = C × X).",
    "La regla de tres solo es válida si la relación entre las magnitudes es proporcional; en contextos financieros revisa además tasas, plazos y redondeos.",
    "Si el divisor es cero, la operación no está definida y la calculadora no devuelve una cifra.",
  ];

  const outcome = solveRuleOfThree(tipo, a, b, c);

  if (!outcome.ok) {
    return {
      headline: [],
      breakdown: [],
      notes,
      warnings: [{ message: outcome.message, severity: "danger" }],
    };
  }

  const result = outcome.value;

  return {
    headline: [
      {
        label: "Incógnita (X)",
        value: result,
        format: "number",
        emphasis: "primary",
        hint:
          tipo === "directa"
            ? `${formatNumber(a, 2)} → ${formatNumber(b, 2)} y ${formatNumber(c, 2)} → X`
            : `${formatNumber(a, 2)} ↔ ${formatNumber(b, 2)} y ${formatNumber(c, 2)} ↔ X`,
      },
      {
        label: "Tipo de proporción",
        value: tipo === "directa" ? "Directa" : "Inversa",
        format: "text",
      },
    ],
    breakdown: [
      { label: "Valor A", value: a, format: "number" },
      { label: "Valor B", value: b, format: "number" },
      { label: "Valor C", value: c, format: "number" },
      { label: "Expresión aplicada", value: outcome.expression, format: "text" },
      { label: "Incógnita (X)", value: result, format: "number", total: true },
      ...(tipo === "directa"
        ? [
            {
              label: "Comprobación",
              value: `${formatNumber(b, 2)} × ${formatNumber(c, 2)} = ${formatNumber(a, 2)} × ${formatNumber(result, 2)}`,
              format: "text" as const,
            },
          ]
        : [
            {
              label: "Comprobación",
              value: `${formatNumber(a, 2)} × ${formatNumber(b, 2)} = ${formatNumber(c, 2)} × ${formatNumber(result, 2)}`,
              format: "text" as const,
            },
          ]),
    ],
    notes,
    warnings: [],
    summary:
      tipo === "directa"
        ? `Regla de tres directa: X = (${formatNumber(b, 2)} × ${formatNumber(c, 2)}) ÷ ${formatNumber(a, 2)} = ${formatNumber(result, 2)}.`
        : `Regla de tres inversa: X = (${formatNumber(a, 2)} × ${formatNumber(b, 2)}) ÷ ${formatNumber(c, 2)} = ${formatNumber(result, 2)}.`,
  };
}

export const reglaDeTresCalculator: CalculatorDefinition<Input> = {
  slug: "regla-de-tres",
  category: "herramientas",
  name: "Regla de tres",
  shortDescription:
    "Resuelve reglas de tres directas e inversas y detecta divisiones por cero.",
  intro:
    "Resuelve la incógnita de una regla de tres con tres valores conocidos, tanto en proporcionalidad directa como inversa. Se usa para recalcular precios, rendimientos, dosis, materiales y mezclas. Si la operación implica dividir entre cero, la herramienta lo advierte y no devuelve una cifra inventada.",
  heading: "Calculadora de regla de tres directa e inversa",
  icon: "Scale",
  engineKey: "rule-of-three",
  fields: [
    {
      name: "tipo",
      label: "Tipo de proporcionalidad",
      type: "select",
      required: true,
      defaultValue: "directa",
      options: [
        { value: "directa", label: "Directa (más es más)" },
        { value: "inversa", label: "Inversa (más es menos)" },
      ],
    },
    {
      name: "a",
      label: "Valor A",
      type: "number",
      required: true,
      defaultValue: 2,
      help: "Primer valor conocido de la proporción.",
    },
    {
      name: "b",
      label: "Valor B",
      type: "number",
      required: true,
      defaultValue: 6,
      help: "Valor conocido que corresponde a A.",
    },
    {
      name: "c",
      label: "Valor C",
      type: "number",
      required: true,
      defaultValue: 10,
      help: "Valor conocido que corresponde a la incógnita X.",
    },
  ],
  schema: inputSchema,
  params: [],
  calculate,
  formulas: [
    {
      title: "Regla de tres directa",
      expression: "X = B × C ÷ A",
      explanation:
        "Si A es a B como C es a X, la incógnita se obtiene multiplicando B por C y dividiendo entre A. A no puede ser cero.",
    },
    {
      title: "Regla de tres inversa",
      expression: "X = A × B ÷ C",
      explanation:
        "Si A es a B cuando C es a X con proporcionalidad inversa, la incógnita se obtiene multiplicando A por B y dividiendo entre C. C no puede ser cero.",
    },
    {
      title: "Verificación de la proporción directa",
      expression: "A ÷ B = C ÷ X",
      explanation:
        "Las dos razones deben ser iguales; sirve para comprobar el resultado.",
    },
    {
      title: "Verificación de la proporción inversa",
      expression: "A × B = C × X",
      explanation:
        "El producto de los extremos debe ser igual al producto de los medios.",
    },
  ],
  examples: [
    {
      title: "Regla de tres directa: 2 → 6 como 10 → X",
      inputs: { tipo: "directa", a: 2, b: 6, c: 10 },
      result: "X = 30",
      explanation: "X = (6 × 10) ÷ 2 = 30.",
    },
    {
      title: "Regla de tres inversa: 2 → 6 cuando 4 → X",
      inputs: { tipo: "inversa", a: 2, b: 6, c: 4 },
      result: "X = 3",
      explanation: "X = (2 × 6) ÷ 4 = 3.",
    },
    {
      title: "División por cero en regla directa",
      inputs: { tipo: "directa", a: 0, b: 6, c: 10 },
      result: "Sin resultado: A no puede ser cero",
      explanation:
        "No existe un número X que cumpla la proporción cuando A es cero; la calculadora lo advierte.",
    },
  ],
  faqs: [
    {
      question: "¿Cuándo uso la regla de tres directa?",
      answer:
        "Cuando al aumentar una magnitud la otra también aumenta en la misma proporción (por ejemplo, más kilos de un producto cuestan más). La incógnita se calcula como X = B × C ÷ A.",
    },
    {
      question: "¿Cuándo uso la regla de tres inversa?",
      answer:
        "Cuando al aumentar una magnitud la otra disminuye en la misma proporción (por ejemplo, más trabajadores tardan menos tiempo). La incógnita se calcula como X = A × B ÷ C.",
    },
    {
      question: "¿Por qué la calculadora rechaza la división por cero?",
      answer:
        "Porque la incógnita se obtiene dividiendo entre A (regla directa) o entre C (regla inversa). Si ese valor es cero, la operación no está definida matemáticamente y no se devuelve NaN ni Infinity.",
    },
    {
      question: "¿Se admiten números negativos?",
      answer:
        "Sí. La proporcionalidad funciona con signos, por ejemplo para variaciones o deudas. El resultado puede ser negativo si los datos lo justifican.",
    },
    {
      question: "¿La regla de tres sirve para intereses o precios?",
      answer:
        "Sirve para proporciones simples, pero para créditos, intereses o impuestos hay reglas propias (tasas, redondeos, vigencias). Usa las calculadoras financieras o tributarias correspondientes.",
    },
  ],
  sources: [
    {
      label: "Proporcionalidad aritmética",
      normativeRef:
        "Operación matemática básica: no requiere normativa colombiana.",
    },
  ],
  lastReviewedAt: "2026-12-03",
  related: ["porcentajes", "conversor-de-unidades", "dias-entre-fechas"],
};
