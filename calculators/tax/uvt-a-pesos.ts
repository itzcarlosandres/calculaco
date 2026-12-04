import { z } from "zod";

import { formatNumber } from "@/lib/format";
import { formatCop, mulMoney, roundPeso } from "@/lib/money";

import {
  blockedResult,
  type CalcContext,
  type CalcResult,
  type CalculatorDefinition,
} from "../types";

import {
  isPositiveParam,
  paramBlockedMessage,
  paramTraceNotes,
  readLegalParam,
} from "./shared";

/**
 * Conversor de UVT a pesos colombianos.
 *
 * El valor de la UVT se resuelve por fecha desde el parámetro legal `uvt`; no
 * se codifica. Si el parámetro está pendiente de verificación o falta, el
 * cálculo se bloquea.
 *
 * Redondeo: se calcula internamente con 4 decimales (HALF_UP) y se presenta en
 * pesos con redondeo HALF_UP al peso.
 */

const inputSchema = z.object({
  cantidadUvt: z.coerce.number().finite().min(0.0001).max(10_000_000),
});

type Input = z.infer<typeof inputSchema>;

function calculate(input: Input, context: CalcContext): CalcResult {
  const uvtParam = readLegalParam(context, "uvt");

  if (!uvtParam) {
    return blockedResult(
      ["uvt"],
      paramBlockedMessage(context, "uvt", "El valor de la UVT"),
    );
  }

  if (!isPositiveParam(uvtParam.value)) {
    return blockedResult(
      ["uvt"],
      "El valor de la UVT registrado no es un monto válido para convertir.",
    );
  }

  const cantidad = input.cantidadUvt;
  const calculoInterno = mulMoney(cantidad, uvtParam.value, 4);
  const pesos = roundPeso(calculoInterno);

  return {
    headline: [
      {
        label: "Equivalente en pesos",
        value: pesos,
        format: "currency",
        emphasis: "primary",
        hint: `${formatNumber(cantidad, 4)} UVT`,
      },
      {
        label: "Valor de la UVT aplicado",
        value: uvtParam.value,
        format: "currency",
        emphasis: "neutral",
      },
    ],
    breakdown: [
      { label: "Cantidad de UVT", value: cantidad, format: "number" },
      {
        label: "Valor de la UVT",
        value: uvtParam.value,
        format: "currency",
        note: "Parámetro legal `uvt` vigente a la fecha de referencia",
      },
      {
        label: "Equivalente en pesos",
        value: pesos,
        format: "currency",
        total: true,
      },
    ],
    notes: [
      "Conversión: pesos = cantidad de UVT × valor de la UVT.",
      "El cálculo interno se hace con 4 decimales y el resultado se presenta en pesos con redondeo HALF_UP al peso.",
      ...paramTraceNotes(
        context,
        uvtParam,
        "Valor de la UVT",
        formatCop(uvtParam.value),
      ),
    ],
    warnings: [
      {
        message:
          "El valor de la UVT cambia cada año. Verifica que la fecha de referencia corresponda al periodo del trámite o de la declaración.",
        severity: "info",
      },
    ],
    summary: `${formatNumber(cantidad, 4)} UVT × ${formatCop(uvtParam.value)} = ${formatCop(pesos)}`,
  };
}

export const uvtAPesosCalculator: CalculatorDefinition<Input> = {
  slug: "uvt-a-pesos",
  category: "tributaria",
  name: "Conversor de UVT a pesos",
  shortDescription:
    "Convierte una cantidad de UVT a pesos colombianos con el valor oficial vigente a la fecha.",
  intro:
    "Convierte unidades de Valor Tributario (UVT) a pesos colombianos usando el valor vigente que resuelve el parámetro legal `uvt` para la fecha de referencia. La herramienta muestra el valor de la UVT aplicado, su vigencia y su fuente, y se bloquea si el parámetro no está verificado: nunca usa un valor estimado.",
  heading: "Convertir UVT a pesos colombianos",
  icon: "Coins",
  engineKey: "uvt-to-cop",
  fields: [
    {
      name: "cantidadUvt",
      label: "Cantidad de UVT",
      type: "number",
      required: true,
      defaultValue: 10,
      min: 0.0001,
      max: 10_000_000,
      step: 0.0001,
      placeholder: "10",
      help: "Puedes ingresar hasta 4 decimales de UVT.",
    },
  ],
  schema: inputSchema,
  params: [{ key: "uvt", label: "Valor de la UVT en pesos", required: true }],
  calculate,
  formulas: [
    {
      title: "Conversión de UVT a pesos",
      expression: "pesos = cantidad_uvt × valor_uvt",
      explanation:
        "El valor de la UVT se toma del parámetro legal `uvt` vigente a la fecha de referencia.",
    },
    {
      title: "Redondeo",
      expression: "resultado = HALF_UP(pesos, 0)",
      explanation:
        "El producto se calcula con 4 decimales internos y se presenta redondeado al peso más cercano.",
    },
  ],
  examples: [
    {
      title: "10 UVT con una UVT hipotética de $50.000",
      inputs: { cantidadUvt: 10 },
      result: "$500.000",
      explanation:
        "10 × 50.000 = 500.000. Es un ejemplo con UVT hipotética: el valor real se toma del parámetro legal `uvt`.",
    },
    {
      title: "1,5 UVT con una UVT hipotética de $50.000",
      inputs: { cantidadUvt: 1.5 },
      result: "$75.000",
      explanation:
        "1,5 × 50.000 = 75.000. La UVT usada en el ejemplo es hipotética.",
    },
    {
      title: "0,1234 UVT con una UVT hipotética de $50.000",
      inputs: { cantidadUvt: 0.1234 },
      result: "$6.170",
      explanation:
        "0,1234 × 50.000 = 6.170. El resultado se redondea al peso.",
    },
  ],
  faqs: [
    {
      question: "¿Qué es la UVT?",
      answer:
        "La Unidad de Valor Tributario (UVT) es la medida de referencia que se usa en Colombia para expresar bases, topes y sanciones tributarias. Su valor en pesos se fija para cada año.",
    },
    {
      question: "¿Quién fija el valor de la UVT?",
      answer:
        "La DIAN fija el valor anual de la UVT mediante resolución, con base en la variación del Índice de Precios al Consumidor. Esta calculadora no trae el valor: lo resuelve del parámetro legal `uvt` vigente a la fecha de cálculo.",
    },
    {
      question: "¿Por qué se redondea al peso?",
      answer:
        "Porque el resultado se expresa en pesos colombianos. Internamente se calcula con 4 decimales y se aplica redondeo HALF_UP al peso para la presentación.",
    },
    {
      question: "¿Puedo usar el resultado para declarar impuestos?",
      answer:
        "Sirve como apoyo orientativo. Para una declaración debes usar el valor oficial de la UVT del periodo y validar el procedimiento con tu contador o con la DIAN.",
    },
    {
      question: "¿Qué pasa si el valor de la UVT no está verificado?",
      answer:
        "La calculadora se bloquea: no convierte ni estima. Se habilita cuando el parámetro legal `uvt` está verificado para la fecha de referencia.",
    },
  ],
  sources: [
    {
      label: "Estatuto Tributario colombiano — Unidad de Valor Tributario",
      normativeRef:
        "Art. 868 E.T. (definición de la UVT) y art. 868-1 E.T. (valor de la UVT).",
    },
    {
      label: "Dirección de Impuestos y Aduanas Nacionales (DIAN)",
      url: "https://www.dian.gov.co",
    },
  ],
  lastReviewedAt: "2026-12-03",
  related: ["pesos-a-uvt", "gmf-4x1000", "iva", "retencion-en-la-fuente"],
};
