import Decimal from "decimal.js";
import { z } from "zod";

import { formatCop } from "@/lib/money";

import {
  type CalcResult,
  type CalcWarning,
  type CalculatorDefinition,
} from "../types";
import {
  CAPITALIZACION_LABELS,
  MAX_FILAS_AMORTIZACION,
  MODALIDAD_LABELS,
  TIPO_TASA_LABELS,
  construirTablaAmortizacion,
  convertirATasaMensual,
  muestrearFilas,
  porcentajeDesdeFactor,
  resultadoNoCalculable,
} from "./shared";

/**
 * Tabla de amortización completa de un crédito.
 *
 * Se muestran todas las filas (hasta 360 periodos = 30 años) con periodo,
 * cuota, interés, abono a capital y saldo insoluto. El gráfico se muestrea como
 * máximo a 60 puntos para que siga siendo legible en pantalla; la tabla conserva
 * todos los periodos.
 *
 * Redondeo: interés del periodo = saldo × tasa, HALF_UP al peso; la última cuota
 * ajusta el saldo exactamente a cero.
 */

const tipoTasaSchema = z.enum([
  "efectiva-anual",
  "nominal-anual",
  "periodica-mensual",
]);

const capitalizacionSchema = z.enum([
  "mensual",
  "trimestral",
  "semestral",
  "anual",
]);

const modalidadSchema = z.enum(["cuota-fija", "abono-constante"]);

const inputSchema = z.object({
  monto: z.coerce.number().finite().min(0).max(1_000_000_000_000),
  tasa: z.coerce.number().finite().min(-100).max(1_000),
  tipoTasa: tipoTasaSchema.default("efectiva-anual"),
  capitalizacion: capitalizacionSchema.default("mensual"),
  plazoMeses: z.coerce
    .number()
    .int()
    .min(0)
    .max(MAX_FILAS_AMORTIZACION)
    .default(12),
  modalidad: modalidadSchema.default("cuota-fija"),
});

type Input = z.infer<typeof inputSchema>;

function calculate(input: Input): CalcResult {
  const warnings: CalcWarning[] = [];

  if (input.monto === 0) {
    return {
      headline: [
        {
          label: "Cuota mensual",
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
            "El monto es cero: no hay deuda que amortizar. Ingresa un monto mayor que cero.",
          severity: "info",
        },
      ],
    };
  }

  if (input.plazoMeses < 1) {
    return resultadoNoCalculable(
      "El plazo debe ser de al menos 1 mes: una tabla de amortización necesita al menos una cuota.",
    );
  }

  if (input.tasa < 0) {
    return resultadoNoCalculable(
      "La tasa de interés no puede ser negativa en un crédito. Si el crédito no cobra intereses, usa una tasa de 0 %.",
    );
  }

  const tasaMensual = convertirATasaMensual({
    tasaPorcentaje: input.tasa,
    tipoTasa: input.tipoTasa,
    capitalizacion: input.capitalizacion,
  });

  if (!tasaMensual) {
    return resultadoNoCalculable(
      "La tasa ingresada no permite una conversión válida a tasa mensual. Revisa el tipo de tasa y la capitalización.",
    );
  }

  if (input.tasa === 0) {
    warnings.push({
      message:
        "La tasa es 0 %: la cuota solo reparte el capital y no se generan intereses.",
      severity: "info",
    });
  }

  const tabla = construirTablaAmortizacion({
    monto: new Decimal(input.monto),
    tasaPeriodica: tasaMensual,
    meses: input.plazoMeses,
    modalidad: input.modalidad,
  });

  if (!tabla) {
    return resultadoNoCalculable(
      "Con esta tasa y este monto la cuota calculada no alcanza a cubrir los intereses. Ajusta el monto, el plazo o la tasa.",
    );
  }

  const puntosGrafico = muestrearFilas(tabla.filas);
  const notas = [
    "El interés de cada periodo se calcula sobre el saldo insoluto y se redondea HALF_UP al peso.",
    "La última cuota se recalcula sobre el saldo remanente para que la tabla cierre exactamente en cero; puede diferir unos pesos.",
    `La tabla admite máximo ${MAX_FILAS_AMORTIZACION} periodos (30 años). Si necesitas un plazo mayor, divide el crédito en dos simulaciones.`,
    `El gráfico se muestrea a ${puntosGrafico.length} puntos de los ${tabla.filas.length} periodos para conservar la legibilidad; la tabla no se muestrea.`,
    `Tasa mensual equivalente aplicada: ${porcentajeDesdeFactor(tasaMensual).toFixed(4)} %.`,
  ];

  const breakdown: CalcResult["breakdown"] = [
    { label: "Monto financiado", value: input.monto, format: "currency" },
    {
      label: input.modalidad === "cuota-fija" ? "Cuota mensual" : "Primera cuota",
      value: tabla.filas[0].cuota,
      format: "currency",
    },
    ...tabla.filas.map((fila) => ({
      label: `Periodo ${fila.periodo}`,
      value: fila.totalCuota,
      format: "currency" as const,
      note: `Interés ${formatCop(fila.interes)} · Capital ${formatCop(fila.abonoCapital)} · Saldo ${formatCop(fila.saldo)}`,
    })),
    {
      label: "Total intereses",
      value: tabla.totalIntereses,
      format: "currency",
    },
    {
      label: "Total pagado",
      value: tabla.totalPagado,
      format: "currency",
      total: true,
    },
  ];

  const chart: CalcResult["chart"] = {
    type: "line",
    labels: puntosGrafico.map((fila) => `Periodo ${fila.periodo}`),
    series: [
      {
        name: "Saldo insoluto",
        data: puntosGrafico.map((fila) => fila.saldo),
      },
      {
        name: "Interés del periodo",
        data: puntosGrafico.map((fila) => fila.interes),
      },
    ],
    valueFormat: "currency",
    caption:
      "Evolución del saldo insoluto y del interés pagado en cada cuota.",
  };

  return {
    headline: [
      {
        label: input.modalidad === "cuota-fija" ? "Cuota mensual" : "Primera cuota",
        value: tabla.filas[0].cuota,
        format: "currency",
        emphasis: "primary",
      },
      {
        label: "Total intereses",
        value: tabla.totalIntereses,
        format: "currency",
        emphasis: "neutral",
      },
      {
        label: "Total pagado",
        value: tabla.totalPagado,
        format: "currency",
        emphasis: "neutral",
      },
    ],
    breakdown,
    chart,
    notes: notas,
    warnings,
    summary: `Tabla de ${tabla.filas.length} cuotas para ${formatCop(input.monto)}: ${formatCop(tabla.filas[0].cuota)} ${input.modalidad === "cuota-fija" ? "de cuota mensual" : "de primera cuota"}, intereses ${formatCop(tabla.totalIntereses)} y total ${formatCop(tabla.totalPagado)}; saldo final $0.`,
  };
}

export const amortizacionCalculator: CalculatorDefinition<Input> = {
  slug: "amortizacion",
  category: "financiera",
  name: "Tabla de amortización",
  shortDescription:
    "Genera la tabla completa de amortización de un crédito: cuota, interés, capital y saldo.",
  intro:
    "Genera la tabla de amortización periodo por periodo de un crédito con cuota fija o abono constante a capital. Cada fila muestra el pago, el interés, el abono a capital y el saldo pendiente; la última cuota ajusta el saldo a cero y el gráfico resume la evolución de la deuda.",
  heading: "Tabla de amortización de créditos",
  icon: "Table",
  engineKey: "amortization",
  fields: [
    {
      name: "monto",
      label: "Monto del crédito",
      type: "currency",
      required: true,
      defaultValue: 1200000,
      placeholder: "1.200.000",
      help: "Valor desembolsado antes de intereses.",
    },
    {
      name: "tasa",
      label: "Tasa de interés",
      type: "percent",
      required: true,
      defaultValue: 1,
      min: -100,
      max: 1000,
      step: 0.01,
      help: "Se interpreta según el tipo de tasa elegido.",
    },
    {
      name: "tipoTasa",
      label: "Tipo de tasa",
      type: "select",
      required: true,
      defaultValue: "periodica-mensual",
      options: Object.entries(TIPO_TASA_LABELS).map(([value, label]) => ({
        value,
        label,
      })),
    },
    {
      name: "capitalizacion",
      label: "Capitalización (solo tasa nominal)",
      type: "select",
      advanced: true,
      defaultValue: "mensual",
      options: Object.entries(CAPITALIZACION_LABELS).map(([value, label]) => ({
        value,
        label,
      })),
    },
    {
      name: "plazoMeses",
      label: "Plazo en meses",
      type: "integer",
      required: true,
      defaultValue: 12,
      min: 1,
      max: MAX_FILAS_AMORTIZACION,
      step: 1,
      help: `Máximo ${MAX_FILAS_AMORTIZACION} periodos (30 años).`,
    },
    {
      name: "modalidad",
      label: "Modalidad de pago",
      type: "select",
      required: true,
      defaultValue: "cuota-fija",
      options: Object.entries(MODALIDAD_LABELS).map(([value, label]) => ({
        value,
        label,
      })),
    },
  ],
  schema: inputSchema,
  params: [],
  calculate,
  formulas: [
    {
      title: "Cuota fija",
      expression: "cuota = P × i ÷ (1 − (1 + i)^−n)",
      explanation:
        "La cuota se mantiene; el interés baja y el abono a capital sube con cada pago.",
    },
    {
      title: "Interés del periodo",
      expression: "interés_k = saldo_(k−1) × i",
      explanation: "Siempre se calcula sobre el saldo insoluto, no sobre el monto inicial.",
    },
    {
      title: "Abono a capital",
      expression: "capital_k = cuota_k − interés_k",
      explanation:
        "Es la parte de la cuota que reduce la deuda. En abono constante, capital_k = P ÷ n.",
    },
    {
      title: "Saldo insoluto",
      expression: "saldo_k = saldo_(k−1) − capital_k",
      explanation:
        "La última fila ajusta el saldo a cero para absorber el redondeo al peso.",
    },
  ],
  examples: [
    {
      title: "1.200.000 a 12 meses con 1 % mensual",
      inputs: {
        monto: 1200000,
        tasa: 1,
        tipoTasa: "periodica-mensual",
        plazoMeses: 12,
        modalidad: "cuota-fija",
      },
      result: "Cuota: $106.619 · Intereses: $79.423 · Total: $1.279.423 · Saldo final: $0",
      explanation:
        "La cuota de la anualidad es 1.200.000 × 0,01 ÷ (1 − 1,01^−12) = 106.618,55, redondeada al peso.",
    },
    {
      title: "1.200.000 a 12 meses con abono constante y 1,5 % mensual",
      inputs: {
        monto: 1200000,
        tasa: 1.5,
        tipoTasa: "periodica-mensual",
        plazoMeses: 12,
        modalidad: "abono-constante",
      },
      result: "Primera cuota: $118.000 · Última cuota: $101.500 · Intereses: $117.000",
      explanation:
        "Se abonan $100.000 de capital cada mes y el interés se calcula sobre el saldo restante.",
    },
    {
      title: "2.000.000 a 60 meses con 12 % EA",
      inputs: {
        monto: 2000000,
        tasa: 12,
        tipoTasa: "efectiva-anual",
        plazoMeses: 60,
        modalidad: "cuota-fija",
      },
      result: "Cuota: $43.871 · Intereses: $632.290 · Total: $2.632.290",
      explanation:
        "El 12 % EA equivale a 0,9489 % mensual; a 60 meses la cuota es 43.871.",
    },
  ],
  faqs: [
    {
      question: "¿Qué muestra cada fila de la tabla?",
      answer:
        "El número de cuota, el valor de la cuota, cuánto de ella es interés, cuánto abona a capital y cuál es el saldo pendiente después del pago. El interés se calcula sobre el saldo anterior.",
    },
    {
      question: "¿Por qué la última cuota no coincide con las demás?",
      answer:
        "Porque el interés y el abono se redondean al peso en cada periodo. Para que el saldo llegue exactamente a cero, la última cuota se recalcula sobre el saldo remanente.",
    },
    {
      question: "¿Por qué hay un límite de 360 periodos?",
      answer:
        "Para que la tabla siga siendo útil y legible en pantalla. 360 cuotas equivalen a 30 años, el plazo máximo habitual de un crédito hipotecario. Un plazo mayor se puede simular en dos tramos.",
    },
    {
      question: "¿Qué modalidad elijo?",
      answer:
        "Cuota fija si quieres el mismo pago cada mes (lo más común en créditos de consumo). Abono constante si prefieres pagar más al inicio y que la cuota baje con el tiempo; suele ahorrar intereses.",
    },
    {
      question: "¿El gráfico muestra todos los periodos?",
      answer:
        "El gráfico se muestrea hasta 60 puntos para que sea legible, incluyendo siempre el último periodo. La tabla sí conserva todos los periodos.",
    },
  ],
  sources: [
    {
      label: "Matemática financiera: sistemas de amortización",
      normativeRef:
        "Sistema francés (cuota fija) y amortización con abono constante a capital. No aplica normativa colombiana específica.",
    },
    {
      label: "Superintendencia Financiera de Colombia",
      normativeRef:
        "Referencia conceptual sobre créditos, tasas y amortización.",
    },
  ],
  lastReviewedAt: "2026-12-03",
  related: ["prestamos", "simulador-de-cuotas", "conversor-de-tasas"],
};
