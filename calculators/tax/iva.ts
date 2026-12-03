import { z } from "zod";

import { formatCop, roundPeso } from "@/lib/money";

import {
  blockedResult,
  type CalcContext,
  type CalcResult,
  type CalculatorDefinition,
} from "../types";

/**
 * Calculadora de IVA (Colombia).
 *
 * Tarifas generales del Estatuto Tributario:
 * - 19 % tarifa general (art. 468 E.T.)
 * - 5 % tarifa diferencial (art. 468-1 E.T.)
 * - 0 % / excluido (art. 477 y ss. E.T.)
 *
 * El valor del parámetro legal `iva-general` se resuelve por fecha; si está
 * pendiente de verificación, la calculadora se bloquea en lugar de suponer 19 %.
 */

const tarifaSchema = z.enum(["general", "5", "0", "personalizada"]);

const inputSchema = z.object({
  monto: z.coerce.number().finite().min(0).max(1_000_000_000_000),
  modo: z.enum(["agregar", "extraer", "calcular"]),
  tarifa: tarifaSchema,
  tarifaPersonalizada: z.coerce.number().finite().min(0).max(100).optional(),
});

type Input = z.infer<typeof inputSchema>;

const TARIFA_LABELS: Record<z.infer<typeof tarifaSchema>, string> = {
  general: "Tarifa general (19 %)",
  "5": "Tarifa diferencial (5 %)",
  "0": "Tarifa 0 % / bien excluido",
  personalizada: "Otra tarifa",
};

function calculate(input: Input, context: CalcContext): CalcResult {
  const notes: string[] = [];
  const warnings: CalcResult["warnings"] = [];

  let tarifa: number;

  if (input.tarifa === "general") {
    const value = context.require("iva-general");
    if (value === null) {
      const resolved = context.get("iva-general");
      return blockedResult(
        ["iva-general"],
        resolved.status === "pending_review"
          ? "La tarifa general de IVA está pendiente de verificación oficial para el periodo seleccionado."
          : "No hay tarifa general de IVA registrada para el periodo seleccionado.",
      );
    }
    tarifa = value;
  } else if (input.tarifa === "personalizada") {
    tarifa = input.tarifaPersonalizada ?? 0;
    notes.push(
      "Estás usando una tarifa personalizada: verifica que corresponda a la naturaleza del bien o servicio.",
    );
  } else {
    tarifa = Number(input.tarifa);
  }

  if (tarifa > 0 && tarifa !== 19 && tarifa !== 5) {
    warnings.push({
      message:
        "La tarifa ingresada no corresponde a las tarifas generales del IVA en Colombia (19 % o 5 %).",
      severity: "warning",
    });
  }

  const factor = tarifa / 100;
  let valorBase: number;
  let valorIva: number;
  let valorTotal: number;

  if (input.modo === "agregar") {
    valorBase = input.monto;
    valorIva = roundPeso(valorBase * factor);
    valorTotal = valorBase + valorIva;
  } else if (input.modo === "extraer") {
    valorTotal = input.monto;
    valorBase = roundPeso(valorTotal / (1 + factor));
    valorIva = valorTotal - valorBase;
  } else {
    valorBase = input.monto;
    valorIva = roundPeso(valorBase * factor);
    valorTotal = valorBase + valorIva;
    notes.push("Modo «solo IVA»: se calcula el impuesto sin sumarlo al valor base.");
  }

  const distribucion: CalcResult["breakdown"] = [
    { label: "Valor sin IVA (base gravable)", value: valorBase, format: "currency" },
    { label: `IVA (${tarifa} %)`, value: valorIva, format: "currency" },
  ];

  if (input.modo !== "calcular") {
    distribucion.push({
      label: "Total con IVA",
      value: valorTotal,
      format: "currency",
      total: true,
    });
  }

  return {
    headline: [
      {
        label: input.modo === "calcular" ? "IVA calculado" : "Total con IVA",
        value: input.modo === "calcular" ? valorIva : valorTotal,
        format: "currency",
        emphasis: "primary",
      },
      {
        label: "Base gravable",
        value: valorBase,
        format: "currency",
        emphasis: "neutral",
      },
    ],
    breakdown: distribucion,
    notes: [
      ...notes,
      "El IVA se redondea al peso. Cuando el impuesto genera fracciones, la DIAN admite el redondeo al peso más cercano.",
    ],
    warnings,
    summary: `Base ${formatCop(valorBase)} · IVA ${tarifa} %: ${formatCop(valorIva)} · Total ${formatCop(valorTotal)}`,
  };
}

export const ivaCalculator: CalculatorDefinition<Input> = {
  slug: "iva",
  category: "tributaria",
  name: "Calculadora de IVA",
  shortDescription:
    "Agrega o extrae el IVA colombiano (19 %, 5 % o 0 %) de cualquier valor.",
  intro:
    "Calcula el IVA de un producto o servicio en Colombia: agrega el impuesto a un valor base, extrae el IVA incluido en un precio final o conoce únicamente el impuesto. Usa las tarifas del Estatuto Tributario y permite tarifas personalizadas cuando el caso lo requiera.",
  heading: "Calculadora de IVA en Colombia",
  icon: "Receipt",
  engineKey: "vat",
  fields: [
    {
      name: "monto",
      label: "Valor",
      type: "currency",
      required: true,
      defaultValue: 100000,
      placeholder: "100.000",
      help: "Precio base o precio final según el modo seleccionado.",
    },
    {
      name: "modo",
      label: "¿Qué quieres hacer?",
      type: "select",
      required: true,
      defaultValue: "agregar",
      options: [
        { value: "agregar", label: "Agregar IVA a un valor sin IVA" },
        { value: "extraer", label: "Extraer el IVA de un valor con IVA" },
        { value: "calcular", label: "Conocer solo el valor del IVA" },
      ],
    },
    {
      name: "tarifa",
      label: "Tarifa de IVA",
      type: "select",
      required: true,
      defaultValue: "general",
      options: Object.entries(TARIFA_LABELS).map(([value, label]) => ({ value, label })),
    },
    {
      name: "tarifaPersonalizada",
      label: "Tarifa personalizada",
      type: "percent",
      advanced: true,
      min: 0,
      max: 100,
      help: "Solo aplica si elegiste «Otra tarifa».",
    },
  ],
  schema: inputSchema,
  params: [{ key: "iva-general", label: "Tarifa general de IVA", required: true }],
  calculate,
  formulas: [
    {
      title: "IVA sobre un valor sin impuesto",
      expression: "iva = base × tarifa ÷ 100",
      explanation:
        "Se multiplica la base gravable por la tarifa vigente y se redondea al peso.",
    },
    {
      title: "IVA incluido en un precio final",
      expression: "base = total ÷ (1 + tarifa ÷ 100); iva = total − base",
      explanation:
        "Se despeja la base gravable del total y el impuesto es la diferencia.",
    },
    {
      title: "Total con IVA",
      expression: "total = base × (1 + tarifa ÷ 100)",
      explanation: "La base se multiplica por el factor de la tarifa.",
    },
  ],
  examples: [
    {
      title: "Agregar IVA del 19 % a 100.000",
      inputs: { monto: 100000, modo: "agregar", tarifa: "general" },
      result: "IVA: 19.000 · Total: 119.000",
      explanation: "100.000 × 19 % = 19.000 y el total es 119.000.",
    },
    {
      title: "Extraer el IVA de un total de 119.000",
      inputs: { monto: 119000, modo: "extraer", tarifa: "general" },
      result: "Base: 100.000 · IVA: 19.000",
      explanation: "119.000 ÷ 1,19 = 100.000 y el IVA es la diferencia.",
    },
    {
      title: "IVA del 5 % sobre 200.000",
      inputs: { monto: 200000, modo: "calcular", tarifa: "5" },
      result: "IVA: 10.000",
      explanation: "200.000 × 5 % = 10.000.",
    },
  ],
  faqs: [
    {
      question: "¿Qué tarifa de IVA aplica en Colombia?",
      answer:
        "La tarifa general es del 19 %. Existe una tarifa diferencial del 5 % para ciertos bienes y servicios, y bienes o servicios excluidos o con tarifa del 0 %.",
    },
    {
      question: "¿Cómo extraigo el IVA de un precio que ya lo incluye?",
      answer:
        "Selecciona el modo «Extraer el IVA» e ingresa el precio final. La herramienta despeja la base gravable dividiendo entre (1 + tarifa) y muestra el impuesto como diferencia.",
    },
    {
      question: "¿El resultado es válido para declarar impuestos?",
      answer:
        "Los resultados son orientativos y sirven como apoyo. La declaración debe validarse con tu contador y con la normativa vigente al momento de la operación.",
    },
    {
      question: "¿Por qué el IVA se redondea al peso?",
      answer:
        "Para evitar fracciones de peso en el resultado final. La herramienta calcula con decimales internamente y redondea el impuesto al peso.",
    },
  ],
  sources: [
    {
      label: "Estatuto Tributario colombiano",
      normativeRef:
        "Arts. 468 (tarifa general), 468-1 (tarifa diferencial) y 477 y ss. (bienes excluidos).",
    },
    {
      label: "Dirección de Impuestos y Aduanas Nacionales (DIAN)",
      url: "https://www.dian.gov.co",
    },
  ],
  lastReviewedAt: "2026-12-03",
  related: ["gmf-4x1000", "uvt-a-pesos", "descuentos", "porcentajes"],
};
