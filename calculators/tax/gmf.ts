import { z } from "zod";

import { formatPercentValue } from "@/lib/format";
import { formatCop, pctOf, roundPeso } from "@/lib/money";

import {
  blockedResult,
  type CalcContext,
  type CalcResult,
  type CalculatorDefinition,
} from "../types";

import { paramBlockedMessage, paramTraceNotes, readLegalParam } from "./shared";

/**
 * Calculadora del Gravamen a los Movimientos Financieros (GMF, «4 × 1000»).
 *
 * La tarifa NO se codifica: se resuelve por fecha desde el parámetro legal
 * `gmf`. Si el parámetro no está verificado, el cálculo se bloquea.
 *
 * Alcance: valor de una operación financiera (gravada o exenta por ser cuenta
 * de ahorro / cuenta de nómina). El GMF pagado es deducible en renta solo al
 * 50 % (art. 115 E.T.); esa deducción no se recalcula aquí.
 */

const tipoOperacionSchema = z.enum(["gravada", "exenta-ahorros", "exenta-nomina"]);

const inputSchema = z.object({
  valor: z.coerce.number().finite().min(0).max(1_000_000_000_000),
  tipoOperacion: tipoOperacionSchema,
});

type Input = z.infer<typeof inputSchema>;

const TIPO_OPERACION_LABELS: Record<z.infer<typeof tipoOperacionSchema>, string> = {
  gravada: "Operación gravada",
  "exenta-ahorros": "Exenta: cuenta de ahorros",
  "exenta-nomina": "Exenta: cuenta de nómina",
};

/** Tarifa máxima razonable para validar el parámetro; no es un valor legal. */
const MAX_TARIFA_PORCENTAJE = 100;

function calculate(input: Input, context: CalcContext): CalcResult {
  const gmfParam = readLegalParam(context, "gmf");

  if (!gmfParam) {
    return blockedResult(
      ["gmf"],
      paramBlockedMessage(context, "gmf", "La tarifa del GMF"),
    );
  }

  if (
    !Number.isFinite(gmfParam.value) ||
    gmfParam.value < 0 ||
    gmfParam.value > MAX_TARIFA_PORCENTAJE
  ) {
    return blockedResult(
      ["gmf"],
      "La tarifa del GMF registrada no es un porcentaje válido: debe estar entre 0 y 100 %.",
    );
  }

  const tarifa = gmfParam.value;
  const valor = input.valor;
  const esExenta = input.tipoOperacion !== "gravada";
  const gravamen = esExenta ? 0 : pctOf(valor, tarifa);
  const neto = roundPeso(valor - gravamen);

  const notes: string[] = [
    "El GMF se liquida sobre el valor de la operación y se redondea al peso con HALF_UP (aproximación al peso más cercano).",
    "La tarifa aplicada proviene del parámetro legal `gmf` vigente a la fecha de referencia; no está codificada en el motor.",
    "El GMF efectivamente pagado es deducible en renta únicamente al 50 % (art. 115 E.T.). Esta herramienta no recalcula esa deducción ni el impuesto de renta.",
  ];

  if (esExenta) {
    notes.push(
      "La operación se marca como exenta (cuenta de ahorros o cuenta de nómina): no se causa GMF. La exención debe estar registrada por el titular ante la entidad financiera.",
    );
  }

  notes.push(
    ...paramTraceNotes(
      context,
      gmfParam,
      "Tarifa del GMF",
      formatPercentValue(tarifa),
    ),
  );

  const warnings: CalcResult["warnings"] = [];

  if (!esExenta) {
    warnings.push({
      message:
        "La deducción del 50 % del GMF se aplica en la declaración de renta y no modifica el valor debitado por la entidad financiera.",
      severity: "info",
    });
  }

  return {
    headline: [
      {
        label: "Gravamen GMF (4 × 1000)",
        value: gravamen,
        format: "currency",
        emphasis: esExenta ? "neutral" : "primary",
        hint: esExenta
          ? "Operación exenta: no se causa GMF"
          : `Tarifa aplicada: ${formatPercentValue(tarifa)}`,
      },
      {
        label: "Valor neto de la operación",
        value: neto,
        format: "currency",
        emphasis: esExenta ? "neutral" : "positive",
      },
    ],
    breakdown: [
      { label: "Valor de la operación", value: valor, format: "currency" },
      {
        label: "Tipo de operación",
        value: TIPO_OPERACION_LABELS[input.tipoOperacion],
        format: "text",
      },
      {
        label: "Tarifa del GMF aplicada",
        value: tarifa,
        format: "percent",
        note: "Parámetro legal `gmf` vigente",
      },
      { label: "Gravamen GMF", value: gravamen, format: "currency" },
      {
        label: "Valor neto de la operación",
        value: neto,
        format: "currency",
        total: true,
      },
    ],
    notes,
    warnings,
    summary: esExenta
      ? `Operación exenta · GMF ${formatCop(0)} · Neto ${formatCop(neto)}`
      : `GMF ${formatPercentValue(tarifa)}: ${formatCop(gravamen)} · Neto ${formatCop(neto)}`,
  };
}

export const gmfCalculator: CalculatorDefinition<Input> = {
  slug: "gmf-4x1000",
  category: "tributaria",
  name: "Calculadora del GMF (4 × 1000)",
  shortDescription:
    "Calcula el Gravamen a los Movimientos Financieros de una operación y el valor neto, con la tarifa oficial vigente.",
  intro:
    "Calcula cuánto se descuenta por el Gravamen a los Movimientos Financieros (GMF, conocido como 4 × 1000) sobre una operación financiera y cuál es el valor neto resultante. Puedes marcar la operación como exenta cuando corresponda a una cuenta de ahorros o de nómina. La tarifa se toma del parámetro legal vigente para la fecha del cálculo: la herramienta no supone porcentajes.",
  heading: "Calculadora del GMF (4 × 1000) en Colombia",
  icon: "Banknote",
  engineKey: "gmf",
  fields: [
    {
      name: "valor",
      label: "Valor de la operación",
      type: "currency",
      required: true,
      defaultValue: 1000000,
      placeholder: "1.000.000",
      help: "Monto del movimiento financiero sobre el que se aplica el gravamen.",
    },
    {
      name: "tipoOperacion",
      label: "Tipo de operación",
      type: "select",
      required: true,
      defaultValue: "gravada",
      options: Object.entries(TIPO_OPERACION_LABELS).map(([value, label]) => ({
        value,
        label,
      })),
      help: "Las cuentas de ahorros y de nómina pueden estar exentas del GMF.",
    },
  ],
  schema: inputSchema,
  params: [{ key: "gmf", label: "Tarifa del GMF", required: true }],
  calculate,
  formulas: [
    {
      title: "Gravamen del GMF",
      expression: "gmf = valor_operación × (tarifa_gmf ÷ 100)",
      explanation:
        "La tarifa proviene del parámetro legal `gmf` vigente a la fecha del cálculo y el resultado se redondea al peso.",
    },
    {
      title: "Valor neto de la operación",
      expression: "neto = valor_operación − gmf",
      explanation:
        "Es el valor que la entidad financiera abona o debita después de aplicar el gravamen.",
    },
    {
      title: "Operación exenta",
      expression: "gmf = 0;  neto = valor_operación",
      explanation:
        "Cuando la operación está exenta (por ejemplo, cuenta de ahorros o de nómina), no se causa el gravamen.",
    },
  ],
  examples: [
    {
      title: "Operación gravada de $1.000.000 (tarifa hipotética del 0,4 %)",
      inputs: { valor: 1000000, tipoOperacion: "gravada" },
      result: "GMF: $4.000 · Neto: $996.000",
      explanation:
        "Ejemplo con una tarifa hipotética del 0,4 %: 1.000.000 × 0,4 % = 4.000. La tarifa real se toma del parámetro legal `gmf` vigente.",
    },
    {
      title: "Retiro de una cuenta de ahorros por $2.000.000",
      inputs: { valor: 2000000, tipoOperacion: "exenta-ahorros" },
      result: "GMF: $0 · Neto: $2.000.000",
      explanation:
        "La operación se marca como exenta: no se causa GMF y el valor neto es el mismo monto de la operación.",
    },
    {
      title: "Pago de nómina por $3.500.000 desde cuenta de nómina",
      inputs: { valor: 3500000, tipoOperacion: "exenta-nomina" },
      result: "GMF: $0 · Neto: $3.500.000",
      explanation:
        "Las cuentas de nómina pueden estar exentas del GMF cuando la exención está registrada.",
    },
  ],
  faqs: [
    {
      question: "¿Qué es el GMF o 4 × 1000?",
      answer:
        "Es el Gravamen a los Movimientos Financieros: un impuesto que se descuenta en ciertas operaciones financieras. El nombre 4 × 1000 alude a una tarifa de referencia de $4 por cada $1.000; la tarifa que aplica esta calculadora es la del parámetro legal `gmf` vigente.",
    },
    {
      question: "¿Cuándo no se paga el GMF?",
      answer:
        "La ley contempla operaciones exentas, entre ellas las de cuentas de ahorro y de nómina cuando la exención está registrada por el titular ante la entidad financiera. Esta herramienta te permite marcar esos casos para no liquidar el gravamen.",
    },
    {
      question: "¿El GMF es deducible en el impuesto de renta?",
      answer:
        "Sí, pero únicamente al 50 % del GMF efectivamente pagado (art. 115 E.T.). Esa deducción se aplica en la declaración de renta y no modifica el valor que debita la entidad financiera; esta calculadora no recalcula la deducción.",
    },
    {
      question: "¿Por qué el resultado puede diferir del extracto bancario?",
      answer:
        "La tarifa puede cambiar por periodo, la entidad aplica sus propios redondeos y pueden intervenir otros conceptos. Verifica siempre el valor con tu entidad y con la normativa vigente en la fecha de la operación.",
    },
    {
      question: "¿Qué pasa si la tarifa del GMF no está verificada?",
      answer:
        "La calculadora se bloquea y no muestra cifras: no se estiman tarifas. El cálculo se habilita cuando el parámetro legal `gmf` está verificado para la fecha de referencia.",
    },
  ],
  sources: [
    {
      label: "Estatuto Tributario colombiano — Gravamen a los Movimientos Financieros",
      normativeRef:
        "Arts. 870 y ss. E.T. (régimen del GMF) y art. 115 E.T. (deducción del 50 % del GMF pagado).",
    },
    {
      label: "Ley 1111 de 2006",
      normativeRef:
        "Art. 1: creación del Gravamen a los Movimientos Financieros (GMF) en Colombia.",
    },
    {
      label: "Dirección de Impuestos y Aduanas Nacionales (DIAN)",
      url: "https://www.dian.gov.co",
    },
  ],
  lastReviewedAt: "2026-12-03",
  related: ["iva", "uvt-a-pesos", "pesos-a-uvt", "retencion-en-la-fuente"],
};
