import { z } from "zod";

import { formatNumber } from "@/lib/format";
import { divideMoney, formatCop } from "@/lib/money";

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
 * Conversor de pesos colombianos a UVT.
 *
 * Usa el mismo parámetro legal `uvt` resuelto por fecha que el conversor de
 * UVT a pesos. Si el valor de la UVT no está verificado, se bloquea.
 *
 * El equivalente en UVT se expresa con 4 decimales (HALF_UP): no es un monto
 * monetario y no se redondea al peso.
 */

const inputSchema = z.object({
  pesos: z.coerce.number().finite().min(1).max(1_000_000_000_000),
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

  const pesos = input.pesos;
  const uvt = divideMoney(pesos, uvtParam.value, 4);

  if (uvt === null) {
    return blockedResult(
      ["uvt"],
      "No fue posible convertir entre pesos y UVT: el valor de la UVT no permite una división válida.",
    );
  }

  return {
    headline: [
      {
        label: "Equivalente en UVT",
        value: uvt,
        format: "number",
        emphasis: "primary",
        hint: `${formatCop(pesos)}`,
      },
      {
        label: "Valor de la UVT aplicado",
        value: uvtParam.value,
        format: "currency",
        emphasis: "neutral",
      },
    ],
    breakdown: [
      { label: "Monto en pesos", value: pesos, format: "currency" },
      {
        label: "Valor de la UVT",
        value: uvtParam.value,
        format: "currency",
        note: "Parámetro legal `uvt` vigente a la fecha de referencia",
      },
      {
        label: "Equivalente en UVT",
        value: uvt,
        format: "number",
        total: true,
      },
    ],
    notes: [
      "Conversión: UVT = pesos ÷ valor de la UVT.",
      "El equivalente en UVT se expresa con 4 decimales (redondeo HALF_UP). No es un monto monetario, por eso no se redondea al peso.",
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
    summary: `${formatCop(pesos)} ÷ ${formatCop(uvtParam.value)} = ${formatNumber(uvt, 4)} UVT`,
  };
}

export const pesosAUvtCalculator: CalculatorDefinition<Input> = {
  slug: "pesos-a-uvt",
  category: "tributaria",
  name: "Conversor de pesos a UVT",
  shortDescription:
    "Convierte un monto en pesos colombianos a UVT con el valor oficial vigente a la fecha.",
  intro:
    "Convierte pesos colombianos a Unidades de Valor Tributario (UVT) con el valor que resuelve el parámetro legal `uvt` para la fecha de referencia. El resultado se expresa con 4 decimales y la herramienta muestra la UVT usada, su vigencia y su fuente; si el parámetro no está verificado, el cálculo se bloquea en lugar de estimar.",
  heading: "Convertir pesos colombianos a UVT",
  icon: "ArrowLeftRight",
  engineKey: "cop-to-uvt",
  fields: [
    {
      name: "pesos",
      label: "Monto en pesos",
      type: "currency",
      required: true,
      defaultValue: 500000,
      placeholder: "500.000",
      help: "Monto en pesos colombianos que quieres expresar en UVT.",
    },
  ],
  schema: inputSchema,
  params: [{ key: "uvt", label: "Valor de la UVT en pesos", required: true }],
  calculate,
  formulas: [
    {
      title: "Conversión de pesos a UVT",
      expression: "uvt = pesos ÷ valor_uvt",
      explanation:
        "El valor de la UVT se toma del parámetro legal `uvt` vigente a la fecha de referencia.",
    },
    {
      title: "Presentación del resultado",
      expression: "resultado = HALF_UP(uvt, 4)",
      explanation:
        "El equivalente en UVT se expresa con 4 decimales; no es un monto monetario y no se redondea al peso.",
    },
  ],
  examples: [
    {
      title: "$500.000 con una UVT hipotética de $50.000",
      inputs: { pesos: 500000 },
      result: "10 UVT",
      explanation:
        "500.000 ÷ 50.000 = 10. Es un ejemplo con UVT hipotética: el valor real se toma del parámetro legal `uvt`.",
    },
    {
      title: "$1.000.000 con una UVT hipotética de $50.000",
      inputs: { pesos: 1000000 },
      result: "20 UVT",
      explanation: "1.000.000 ÷ 50.000 = 20.",
    },
    {
      title: "$25.000 con una UVT hipotética de $50.000",
      inputs: { pesos: 25000 },
      result: "0,5 UVT",
      explanation: "25.000 ÷ 50.000 = 0,5.",
    },
  ],
  faqs: [
    {
      question: "¿Para qué se usa la conversión de pesos a UVT?",
      answer:
        "Muchos topes, bases y sanciones tributarias están expresados en UVT. Convertir un monto en pesos a UVT permite compararlo con esos rangos o preparar una declaración.",
    },
    {
      question: "¿Cuántos decimales tiene el resultado?",
      answer:
        "Se muestran 4 decimales con redondeo HALF_UP. Algunos formularios o trámites exigen una aproximación distinta: verifica la regla del documento que estés diligenciando.",
    },
    {
      question: "¿Qué valor de UVT usa la calculadora?",
      answer:
        "El valor vigente a la fecha de referencia, resuelto desde el parámetro legal `uvt`. La herramienta muestra ese valor y su fuente junto al resultado; no usa cifras fijas.",
    },
    {
      question: "¿El resultado equivale a un valor en pesos?",
      answer:
        "No. El resultado es una cantidad de UVT (una unidad de referencia), no un monto en pesos. Para obtener pesos debes multiplicar por el valor de la UVT del periodo.",
    },
    {
      question: "¿Qué pasa si el valor de la UVT no está verificado?",
      answer:
        "La calculadora se bloquea y no muestra cifras: no se estima el valor de la UVT. El cálculo se habilita cuando el parámetro legal está verificado para la fecha de referencia.",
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
  related: ["uvt-a-pesos", "gmf-4x1000", "iva", "retencion-en-la-fuente"],
};
