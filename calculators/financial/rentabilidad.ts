import Decimal from "decimal.js";
import { z } from "zod";

import { formatCop } from "@/lib/money";

import {
  type CalcResult,
  type CalcWarning,
  type CalculatorDefinition,
} from "../types";
import { MAX_MESES_PRESTAMO, resultadoNoCalculable } from "./shared";

/**
 * Rentabilidad de una inversión.
 *
 * - Rentabilidad total: `(valor final + retiros) ÷ (inversión + aportes) − 1`.
 * - Rentabilidad anualizada: `(1 + rentabilidad total)^(12 ÷ plazo_meses) − 1`.
 * - TIR: solo se reporta cuando hay **un único flujo de entrada** (inversión
 *   inicial en el mes 0) y **un único flujo de salida** (valor final al plazo).
 *   En ese caso la rentabilidad anualizada es exactamente la TIR. Si existen
 *   aportes o retiros sin fecha, la TIR no está identificada: se emite una
 *   advertencia y no se calcula.
 *
 * La anualización supone que todo el capital permaneció invertido el plazo
 * completo; es una aproximación cuando hay flujos intermedios y se documenta en
 * las notas.
 */

const inputSchema = z.object({
  // Sin `default`: la Server Action debe recibir estos valores explícitamente.
  // El formulario los precarga con sus defaults, pero una petición manipulada
  // con el cuerpo vacío se rechaza en lugar de calcular sobre cero.
  inversionInicial: z.coerce
    .number({ error: "Ingresa la inversión inicial" })
    .finite()
    .min(0)
    .max(1_000_000_000_000),
  valorFinal: z.coerce
    .number({ error: "Ingresa el valor final" })
    .finite()
    .min(0)
    .max(1_000_000_000_000),
  plazoMeses: z.coerce
    .number({ error: "Ingresa el plazo en meses" })
    .int()
    .min(0)
    .max(MAX_MESES_PRESTAMO),
  aportes: z.coerce.number().finite().min(0).max(1_000_000_000_000).default(0),
  retiros: z.coerce.number().finite().min(0).max(1_000_000_000_000).default(0),
});

type Input = z.infer<typeof inputSchema>;

function calculate(input: Input): CalcResult {
  const warnings: CalcWarning[] = [];

  const invertido = new Decimal(input.inversionInicial).plus(input.aportes);
  const recuperado = new Decimal(input.valorFinal).plus(input.retiros);

  if (invertido.lte(0)) {
    return resultadoNoCalculable(
      "El total invertido es cero: no hay base para calcular una rentabilidad. Ingresa la inversión inicial o los aportes.",
    );
  }

  const ganancia = recuperado.minus(invertido);
  const rentabilidadTotal = recuperado.div(invertido).minus(1);
  const tieneFlujosIntermedios = input.aportes > 0 || input.retiros > 0;

  let rentabilidadAnualizada: Decimal | null = null;
  if (input.plazoMeses > 0) {
    const base = new Decimal(1).plus(rentabilidadTotal);
    // Una pérdida total (base 0) anualiza a −100 %; base negativa es imposible
    // porque todos los importes de entrada son no negativos.
    if (base.gte(0)) {
      rentabilidadAnualizada = base
        .pow(new Decimal(12).div(input.plazoMeses))
        .minus(1);
    }
  } else {
    warnings.push({
      message:
        "El plazo es de 0 meses: no es posible anualizar la rentabilidad. Ingresa el tiempo de la inversión.",
      severity: "info",
    });
  }

  if (ganancia.lt(0)) {
    warnings.push({
      message:
        "La inversión generó una pérdida: el valor recuperado es menor que el invertido.",
      severity: "warning",
    });
  }

  const tirIdentificable =
    !tieneFlujosIntermedios && input.plazoMeses > 0 && rentabilidadAnualizada !== null;

  if (tieneFlujosIntermedios) {
    warnings.push({
      message:
        "No se calcula la TIR: hay aportes o retiros sin fecha, y la TIR depende del momento exacto de cada flujo. La rentabilidad anualizada mostrada es una aproximación que supone todo el capital invertido durante todo el plazo.",
      severity: "warning",
    });
  }

  const totalInvertidoNum = invertido.toNumber();
  const totalRecuperadoNum = recuperado.toNumber();
  const gananciaNum = ganancia.toNumber();
  const rentabilidadTotalPct = Number((rentabilidadTotal.toNumber() * 100).toFixed(4));
  const rentabilidadAnualizadaPct =
    rentabilidadAnualizada === null
      ? null
      : Number((rentabilidadAnualizada.toNumber() * 100).toFixed(4));

  const notas = [
    "La rentabilidad total relaciona todo lo recuperado (valor final más retiros) con todo lo invertido (inversión inicial más aportes).",
    "La rentabilidad anualizada supone que el capital permaneció invertido el plazo completo; no es una TIR cuando hay aportes o retiros intermedios.",
    "Los resultados son nominales: no descuentan inflación ni impuestos. Para rentabilidad real resta la inflación anual con la calculadora de inflación.",
  ];

  const breakdown: CalcResult["breakdown"] = [
    { label: "Inversión inicial", value: input.inversionInicial, format: "currency" },
  ];
  if (input.aportes > 0) {
    breakdown.push({ label: "Aportes adicionales", value: input.aportes, format: "currency" });
  }
  breakdown.push(
    { label: "Total invertido", value: totalInvertidoNum, format: "currency" },
    { label: "Valor final", value: input.valorFinal, format: "currency" },
  );
  if (input.retiros > 0) {
    breakdown.push({ label: "Retiros", value: input.retiros, format: "currency" });
  }
  breakdown.push(
    { label: "Total recuperado", value: totalRecuperadoNum, format: "currency" },
    {
      label: gananciaNum >= 0 ? "Ganancia" : "Pérdida",
      value: Math.abs(gananciaNum),
      format: "currency",
    },
    {
      label: "Rentabilidad total",
      value: rentabilidadTotalPct,
      format: "percent",
    },
  );
  if (rentabilidadAnualizadaPct !== null) {
    breakdown.push({
      label: "Rentabilidad anualizada",
      value: rentabilidadAnualizadaPct,
      format: "percent",
      note: tirIdentificable
        ? "TIR anual equivalente (flujo único)."
        : "Aproximación que supone el capital invertido todo el plazo.",
    });
  }
  if (tirIdentificable && rentabilidadAnualizadaPct !== null) {
    breakdown.push({
      label: "TIR anual",
      value: rentabilidadAnualizadaPct,
      format: "percent",
      total: true,
    });
  }

  const headline: CalcResult["headline"] = [
    {
      label: gananciaNum >= 0 ? "Ganancia" : "Pérdida",
      value: Math.abs(gananciaNum),
      format: "currency",
      emphasis: gananciaNum >= 0 ? "positive" : "warning",
    },
    {
      label: "Rentabilidad total",
      value: rentabilidadTotalPct,
      format: "percent",
      emphasis: rentabilidadTotalPct >= 0 ? "primary" : "warning",
    },
  ];
  if (rentabilidadAnualizadaPct !== null) {
    headline.push({
      label: "Rentabilidad anualizada",
      value: rentabilidadAnualizadaPct,
      format: "percent",
      emphasis: rentabilidadAnualizadaPct >= 0 ? "neutral" : "warning",
      hint: tirIdentificable ? "Equivale a la TIR con flujo único" : "Aproximación",
    });
  }

  return {
    headline,
    breakdown,
    notes: notas,
    warnings,
    summary: `Invertiste ${formatCop(totalInvertidoNum)} y recuperaste ${formatCop(totalRecuperadoNum)}: ganancia ${formatCop(gananciaNum)} (${rentabilidadTotalPct} % en total${rentabilidadAnualizadaPct !== null ? `, ${rentabilidadAnualizadaPct} % anualizada` : ""}).`,
  };
}

export const rentabilidadCalculator: CalculatorDefinition<Input> = {
  slug: "rentabilidad",
  category: "financiera",
  name: "Calculadora de rentabilidad",
  shortDescription:
    "Calcula la rentabilidad total y anualizada de una inversión, con o sin aportes.",
  intro:
    "Mide qué tan rentable fue una inversión: compara lo que invertiste con lo que recuperaste y obtén la rentabilidad total y la anualizada. Si hay aportes o retiros, la herramienta te advierte que la TIR no está identificada sin las fechas de cada flujo.",
  heading: "Calculadora de rentabilidad de inversiones",
  icon: "LineChart",
  engineKey: "profitability",
  fields: [
    {
      name: "inversionInicial",
      label: "Inversión inicial",
      type: "currency",
      required: true,
      defaultValue: 1000000,
      placeholder: "1.000.000",
      help: "Dinero aportado al inicio de la inversión.",
    },
    {
      name: "valorFinal",
      label: "Valor final",
      type: "currency",
      required: true,
      defaultValue: 1500000,
      placeholder: "1.500.000",
      help: "Valor de la inversión al final del plazo.",
    },
    {
      name: "plazoMeses",
      label: "Plazo en meses",
      type: "integer",
      required: true,
      defaultValue: 24,
      min: 0,
      max: MAX_MESES_PRESTAMO,
      step: 1,
      help: "Tiempo que permaneció invertido el dinero.",
    },
    {
      name: "aportes",
      label: "Aportes adicionales",
      type: "currency",
      advanced: true,
      defaultValue: 0,
      min: 0,
      help: "Opcional. Total de aportes hechos después del inicial.",
    },
    {
      name: "retiros",
      label: "Retiros",
      type: "currency",
      advanced: true,
      defaultValue: 0,
      min: 0,
      help: "Opcional. Total de retiros hechos antes del final.",
    },
  ],
  schema: inputSchema,
  params: [],
  calculate,
  formulas: [
    {
      title: "Rentabilidad total",
      expression: "rentabilidad = (valor final + retiros) ÷ (inversión + aportes) − 1",
      explanation:
        "Relaciona todo lo recuperado con todo lo invertido y se expresa en porcentaje.",
    },
    {
      title: "Rentabilidad anualizada",
      expression: "anual = (1 + rentabilidad total)^(12 ÷ meses) − 1",
      explanation:
        "Convierte la rentabilidad del periodo a una tasa anual equivalente. Es exacta solo si no hubo flujos intermedios.",
    },
    {
      title: "TIR con flujo único",
      expression: "TIR = (valor final ÷ inversión)^(12 ÷ meses) − 1",
      explanation:
        "Con una única entrada al inicio y una única salida al final, la TIR anual coincide con la rentabilidad anualizada. Con flujos intermedios se necesitan sus fechas y no se calcula aquí.",
    },
  ],
  examples: [
    {
      title: "1.000.000 que se convierten en 1.500.000 en 24 meses",
      inputs: {
        inversionInicial: 1000000,
        valorFinal: 1500000,
        plazoMeses: 24,
      },
      result: "Rentabilidad total: 50 % · Anualizada: 22,4745 %",
      explanation:
        "(1.500.000 ÷ 1.000.000) = 1,5; 1,5^(12/24) − 1 = 22,4745 % anual.",
    },
    {
      title: "1.000.000 que se convierten en 800.000 en 12 meses",
      inputs: {
        inversionInicial: 1000000,
        valorFinal: 800000,
        plazoMeses: 12,
      },
      result: "Pérdida: $200.000 · Rentabilidad total y anual: −20 %",
      explanation: "800.000 ÷ 1.000.000 − 1 = −20 %.",
    },
    {
      title: "1.000.000 invertidos más 500.000 aportados, con 1.800.000 al final",
      inputs: {
        inversionInicial: 1000000,
        aportes: 500000,
        valorFinal: 1800000,
        plazoMeses: 12,
      },
      result: "Rentabilidad total: 20 % · TIR no calculada",
      explanation:
        "Se recuperó 1.800.000 sobre 1.500.000 invertidos; la TIR requiere conocer cuándo se aportaron los 500.000, por eso solo se advierte.",
    },
  ],
  faqs: [
    {
      question: "¿Qué es la TIR y por qué no siempre se calcula?",
      answer:
        "La TIR es la tasa que hace que el valor presente de los flujos sea cero. Necesita el monto y la fecha de cada flujo; si hay aportes o retiros sin fecha, no está identificada y la calculadora solo emite una advertencia.",
    },
    {
      question: "¿Rentabilidad total y anualizada son lo mismo?",
      answer:
        "No. La total mide el cambio en todo el periodo (por ejemplo, 50 % en dos años). La anualizada expresa ese resultado como una tasa equivalente por año (22,47 % en el ejemplo).",
    },
    {
      question: "¿Debo restar la inflación para hablar de rentabilidad real?",
      answer:
        "Sí. La rentabilidad que muestra la calculadora es nominal. Para conocer la rentabilidad real se descuenta la inflación del periodo, que puedes estimar con la calculadora de inflación.",
    },
    {
      question: "¿Incluye comisiones e impuestos?",
      answer:
        "No. Ingresa el valor final neto de comisiones y usa el resultado como referencia antes de impuestos. Las comisiones reducen la rentabilidad real de la inversión.",
    },
    {
      question: "¿Puedo simular una pérdida?",
      answer:
        "Sí. Si el valor final es menor que la inversión, la herramienta muestra una pérdida y una rentabilidad negativa, incluso con retiros.",
    },
  ],
  sources: [
    {
      label: "Matemática financiera: rentabilidad y valor del dinero en el tiempo",
      normativeRef:
        "Fórmulas de rentabilidad simple, anualización y TIR con flujo único. No aplica normativa colombiana específica.",
    },
    {
      label: "Superintendencia Financiera de Colombia",
      normativeRef:
        "Referencia conceptual sobre rendimientos y riesgos de las inversiones.",
    },
  ],
  lastReviewedAt: "2026-12-03",
  related: ["interes-compuesto", "ahorro", "inflacion"],
};
