import Decimal from "decimal.js";
import { z } from "zod";

import { formatCop } from "@/lib/money";

import {
  blockedResult,
  type CalcContext,
  type CalcResult,
  type CalcWarning,
  type CalculatorDefinition,
} from "../types";
import {
  booleanInput,
  factorDesdePorcentaje,
  pesosDesdeDecimal,
} from "./shared";

/**
 * Calculadora de descuentos de precio con IVA opcional.
 *
 * El descuento puede ser porcentual, un valor fijo o ambos; el total nunca
 * supera el precio (el precio final se lleva a cero como mínimo). El IVA es
 * opcional: si se elige la tarifa general se resuelve el parámetro legal
 * `iva-general` y, si no está verificado, la calculadora se bloquea en lugar de
 * suponer el 19 %.
 */

const tarifaIvaSchema = z.enum(["general", "5", "0", "personalizada"]);

const inputSchema = z.object({
  precio: z.coerce.number().finite().min(0).max(1_000_000_000_000),
  descuentoPorcentaje: z.coerce.number().finite().min(0).max(100).default(0),
  descuentoValor: z.coerce.number().finite().min(0).max(1_000_000_000_000).default(0),
  conIva: booleanInput.default(false),
  tarifaIva: tarifaIvaSchema.default("general"),
  tarifaIvaPersonalizada: z.coerce.number().finite().min(0).max(100).optional(),
});

type Input = z.infer<typeof inputSchema>;

const TARIFA_LABELS: Record<z.infer<typeof tarifaIvaSchema>, string> = {
  general: "Tarifa general de IVA",
  "5": "Tarifa diferencial del 5 %",
  "0": "Tarifa 0 % / excluido",
  personalizada: "Otra tarifa",
};

function calculate(input: Input, context: CalcContext): CalcResult {
  const warnings: CalcWarning[] = [];

  if (input.precio === 0) {
    return {
      headline: [
        { label: "Precio final", value: 0, format: "currency", emphasis: "primary" },
      ],
      breakdown: [],
      notes: [],
      warnings: [
        {
          message:
            "El precio es cero: no hay valor sobre el cual aplicar el descuento.",
          severity: "info",
        },
      ],
    };
  }

  if (input.descuentoPorcentaje === 0 && input.descuentoValor === 0) {
    warnings.push({
      message:
        "No ingresaste ningún descuento: el precio final es el precio base (más IVA si lo activaste).",
      severity: "info",
    });
  }

  const precio = new Decimal(input.precio);
  const descuentoPorcentualExacto = precio.mul(
    factorDesdePorcentaje(input.descuentoPorcentaje),
  );
  const descuentoExacto = descuentoPorcentualExacto.plus(input.descuentoValor);

  let descuentoTotal: number;
  if (descuentoExacto.gt(precio)) {
    descuentoTotal = pesosDesdeDecimal(precio);
    warnings.push({
      message:
        "El descuento supera el precio: el precio final se lleva a cero. Verifica los valores del descuento porcentual y del valor fijo.",
      severity: "warning",
    });
  } else {
    descuentoTotal = pesosDesdeDecimal(descuentoExacto);
  }

  if (input.descuentoPorcentaje === 100) {
    warnings.push({
      message: "El descuento del 100 % deja el producto sin costo.",
      severity: "info",
    });
  }

  const descuentoPorcentual = pesosDesdeDecimal(descuentoPorcentualExacto);
  const precioConDescuento = Math.max(
    0,
    pesosDesdeDecimal(precio) - descuentoTotal,
  );

  let tarifaIva: number | null = null;
  if (input.conIva) {
    if (input.tarifaIva === "general") {
      const resuelta = context.require("iva-general");
      if (resuelta === null) {
        const estado = context.get("iva-general");
        return blockedResult(
          ["iva-general"],
          estado.status === "pending_review"
            ? "La tarifa general de IVA está pendiente de verificación oficial para el periodo seleccionado."
            : "No hay una tarifa general de IVA registrada para el periodo seleccionado.",
        );
      }
      tarifaIva = resuelta;
    } else if (input.tarifaIva === "personalizada") {
      tarifaIva = input.tarifaIvaPersonalizada ?? 0;
      warnings.push({
        message:
          "Estás usando una tarifa de IVA personalizada: confirma que corresponde a la naturaleza del bien o servicio.",
        severity: "info",
      });
    } else {
      tarifaIva = Number(input.tarifaIva);
    }

    if (tarifaIva > 0 && tarifaIva !== 19 && tarifaIva !== 5) {
      warnings.push({
        message:
          "La tarifa de IVA ingresada no corresponde a las tarifas generales en Colombia (19 % o 5 %).",
        severity: "warning",
      });
    }
  }

  const iva =
    tarifaIva === null
      ? 0
      : pesosDesdeDecimal(
          new Decimal(precioConDescuento).mul(factorDesdePorcentaje(tarifaIva)),
        );
  const precioFinal = precioConDescuento + iva;

  const notas = [
    "El descuento porcentual se calcula sobre el precio base; el valor fijo se resta después. Si la suma supera el precio, el precio con descuento se lleva a cero.",
    "El IVA, cuando se activa, se calcula sobre el precio ya descontado y se redondea HALF_UP al peso.",
    "El «ahorro» corresponde únicamente al descuento; el IVA no es un ahorro sino un impuesto que se suma al precio final.",
  ];

  const breakdown: CalcResult["breakdown"] = [
    { label: "Precio base", value: input.precio, format: "currency" },
    {
      label: "Descuento porcentual",
      value: descuentoPorcentual,
      format: "currency",
      note: `${input.descuentoPorcentaje} % del precio`,
    },
  ];
  if (input.descuentoValor > 0) {
    breakdown.push({
      label: "Descuento por valor fijo",
      value: input.descuentoValor,
      format: "currency",
    });
  }
  breakdown.push(
    { label: "Descuento total", value: descuentoTotal, format: "currency" },
    {
      label: "Precio con descuento",
      value: precioConDescuento,
      format: "currency",
    },
  );
  if (tarifaIva !== null) {
    breakdown.push({
      label: `IVA (${tarifaIva} %)`,
      value: iva,
      format: "currency",
      note: "Calculado sobre el precio ya descontado.",
    });
  }
  breakdown.push({
    label: "Precio final",
    value: precioFinal,
    format: "currency",
    total: true,
  });

  return {
    headline: [
      {
        label: "Precio final",
        value: precioFinal,
        format: "currency",
        emphasis: "primary",
      },
      {
        label: "Ahorro por descuento",
        value: descuentoTotal,
        format: "currency",
        emphasis: "positive",
      },
      ...(tarifaIva !== null
        ? [
            {
              label: "IVA",
              value: iva,
              format: "currency" as const,
              emphasis: "neutral" as const,
            },
          ]
        : []),
    ],
    breakdown,
    notes: notas,
    warnings,
    summary: `Precio ${formatCop(input.precio)} − descuento ${formatCop(descuentoTotal)}${tarifaIva !== null ? ` + IVA ${formatCop(iva)}` : ""} = ${formatCop(precioFinal)}.`,
  };
}

export const descuentosCalculator: CalculatorDefinition<Input> = {
  slug: "descuentos",
  category: "financiera",
  name: "Calculadora de descuentos",
  shortDescription:
    "Calcula el precio final con descuento porcentual o valor fijo, con IVA opcional.",
  intro:
    "Calcula cuánto pagas por un producto después de aplicar un descuento porcentual, un valor fijo o ambos, y cuánto ahorras. También puedes agregar el IVA sobre el precio ya descontado para conocer el total a pagar en caja.",
  heading: "Calculadora de descuentos e IVA",
  icon: "Tag",
  engineKey: "discounts",
  fields: [
    {
      name: "precio",
      label: "Precio base",
      type: "currency",
      required: true,
      defaultValue: 200000,
      placeholder: "200.000",
      help: "Precio antes de descuentos e impuestos.",
    },
    {
      name: "descuentoPorcentaje",
      label: "Descuento (%)",
      type: "percent",
      required: true,
      defaultValue: 20,
      min: 0,
      max: 100,
      step: 0.01,
      help: "Porcentaje que se descuenta del precio base.",
    },
    {
      name: "descuentoValor",
      label: "Descuento adicional (valor fijo)",
      type: "currency",
      advanced: true,
      defaultValue: 0,
      min: 0,
      help: "Opcional. Se resta después del descuento porcentual.",
    },
    {
      name: "conIva",
      label: "Agregar IVA",
      type: "boolean",
      advanced: true,
      defaultValue: false,
      help: "Calcula el IVA sobre el precio ya descontado.",
    },
    {
      name: "tarifaIva",
      label: "Tarifa de IVA",
      type: "select",
      advanced: true,
      defaultValue: "general",
      options: Object.entries(TARIFA_LABELS).map(([value, label]) => ({
        value,
        label,
      })),
    },
    {
      name: "tarifaIvaPersonalizada",
      label: "Tarifa personalizada de IVA (%)",
      type: "percent",
      advanced: true,
      min: 0,
      max: 100,
      help: "Solo aplica si elegiste «Otra tarifa».",
    },
  ],
  schema: inputSchema,
  params: [
    {
      key: "iva-general",
      label: "Tarifa general de IVA",
      required: false,
    },
  ],
  calculate,
  formulas: [
    {
      title: "Descuento porcentual",
      expression: "descuento_% = precio × porcentaje ÷ 100",
      explanation:
        "Se calcula sobre el precio base y se redondea HALF_UP al peso.",
    },
    {
      title: "Descuento total",
      expression: "descuento = descuento_% + descuento_fijo",
      explanation:
        "Si la suma supera el precio, el precio con descuento se lleva a cero como mínimo.",
    },
    {
      title: "Precio con descuento",
      expression: "precio_desc = precio − descuento",
      explanation: "Nunca es negativo.",
    },
    {
      title: "Precio final con IVA",
      expression: "precio_final = precio_desc × (1 + IVA ÷ 100)",
      explanation:
        "El IVA se aplica sobre el precio ya descontado y se redondea al peso.",
    },
  ],
  examples: [
    {
      title: "200.000 con 20 % de descuento y 10.000 menos",
      inputs: {
        precio: 200000,
        descuentoPorcentaje: 20,
        descuentoValor: 10000,
        conIva: "false",
      },
      result: "Precio final: $150.000 · Ahorro: $50.000",
      explanation:
        "20 % de 200.000 = 40.000; más 10.000 de descuento fijo = 50.000 de ahorro.",
    },
    {
      title: "200.000 con 20 % y 10.000 menos, más IVA general del 19 %",
      inputs: {
        precio: 200000,
        descuentoPorcentaje: 20,
        descuentoValor: 10000,
        conIva: "true",
        tarifaIva: "general",
      },
      result: "IVA: $28.500 · Precio final: $178.500",
      explanation:
        "El IVA se calcula sobre 150.000: 150.000 × 19 % = 28.500.",
    },
    {
      title: "100.000 con 15 % de descuento, sin IVA",
      inputs: {
        precio: 100000,
        descuentoPorcentaje: 15,
        conIva: "false",
      },
      result: "Precio final: $85.000 · Ahorro: $15.000",
      explanation: "100.000 − (100.000 × 15 %) = 85.000.",
    },
  ],
  faqs: [
    {
      question: "¿El descuento se aplica antes o después del IVA?",
      answer:
        "Primero se aplica el descuento sobre el precio base y el IVA se calcula sobre el precio ya descontado. Así lo hace normalmente el comercio en Colombia.",
    },
    {
      question: "¿Puedo combinar descuento porcentual y valor fijo?",
      answer:
        "Sí. Primero se calcula el porcentaje sobre el precio base y luego se resta el valor fijo. Si la suma de ambos supera el precio, el precio final se lleva a cero y la herramienta te advierte.",
    },
    {
      question: "¿La tarifa de IVA la puedo cambiar?",
      answer:
        "Sí. Puedes usar la tarifa general verificada, la diferencial del 5 %, 0 % para bienes excluidos o una tarifa personalizada. Si la tarifa general no está verificada para el periodo, el cálculo se bloquea y no se asume ningún valor.",
    },
    {
      question: "¿Cuánto ahorro realmente?",
      answer:
        "El ahorro es el descuento aplicado sobre el precio. Si agregas IVA, el precio final incluye el impuesto y no debe confundirse con un ahorro.",
    },
    {
      question: "¿Qué pasa si el descuento es del 100 %?",
      answer:
        "El precio con descuento queda en cero. Si activas el IVA, el impuesto también será cero porque la base es cero.",
    },
  ],
  sources: [
    {
      label: "Estatuto Tributario colombiano — IVA",
      normativeRef:
        "Arts. 468 (tarifa general), 468-1 (tarifa diferencial) y 477 y ss. (bienes excluidos).",
    },
    {
      label: "Dirección de Impuestos y Aduanas Nacionales (DIAN)",
      normativeRef:
        "Referencia sobre el impuesto sobre las ventas; la tarifa aplicada se toma del parámetro legal verificado.",
    },
    {
      label: "Matemática financiera: descuentos y porcentajes",
      normativeRef:
        "Fórmulas de descuento porcentual y valor fijo. No aplica normativa colombiana específica.",
    },
  ],
  lastReviewedAt: "2026-12-03",
  related: ["porcentajes", "iva", "inflacion"],
};
