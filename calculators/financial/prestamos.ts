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
  MAX_MESES_PRESTAMO,
  MODALIDAD_LABELS,
  TIPO_TASA_LABELS,
  construirTablaAmortizacion,
  convertirATasaMensual,
  factorDesdePorcentaje,
  porcentajeDesdeFactor,
  resultadoNoCalculable,
} from "./shared";

/**
 * Calculadora de préstamos (crédito de consumo / libre inversión).
 *
 * Sistemas de pago soportados:
 * - **Cuota fija** (anualidad vencida, sistema francés): la cuota se mantiene
 *   constante y cambia la proporción interés/capital de cada pago.
 * - **Abono constante a capital**: cada mes se abona el mismo capital
 *   (`monto ÷ plazo`) y la cuota baja porque los intereses se calculan sobre el
 *   saldo insoluto.
 *
 * Redondeo: el interés de cada periodo se redondea HALF_UP al peso y la última
 * cuota se recalcula sobre el saldo remanente para cerrar en cero. Por eso el
 * total de intereses puede diferir en unos pesos del valor teórico continuo.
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
    .max(MAX_MESES_PRESTAMO)
    .default(36),
  modalidad: modalidadSchema.default("cuota-fija"),
  seguroVidaPorcentaje: z.coerce.number().finite().min(0).max(10).default(0),
  seguroMensual: z.coerce.number().finite().min(0).max(10_000_000).default(0),
});

type Input = z.infer<typeof inputSchema>;

function calculate(input: Input): CalcResult {
  const warnings: CalcWarning[] = [];
  const notas = [
    "El interés de cada periodo se calcula sobre el saldo insoluto y se redondea HALF_UP al peso.",
    "La última cuota se ajusta sobre el saldo remanente para que la deuda cierre exactamente en cero; puede diferir unos pesos de las demás cuotas.",
  ];

  if (input.monto === 0) {
    return {
      headline: [
        { label: "Cuota mensual", value: 0, format: "currency", emphasis: "primary" },
      ],
      breakdown: [],
      notes: notas,
      warnings: [
        {
          message:
            "El monto del crédito es cero: no hay nada que financiar. Ingresa un monto mayor que cero.",
          severity: "info",
        },
      ],
    };
  }

  if (input.plazoMeses < 1) {
    return resultadoNoCalculable(
      "El plazo debe ser de al menos 1 mes para construir la tabla de pagos.",
    );
  }

  if (input.tasa < 0) {
    return resultadoNoCalculable(
      "La tasa de interés no puede ser negativa en un crédito. Si quieres simular un crédito sin interés, usa una tasa de 0 %.",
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
        "La tasa es 0 %: el crédito no genera intereses y la cuota solo reparte el capital entre los meses del plazo.",
      severity: "info",
    });
  } else if (porcentajeDesdeFactor(tasaMensual) >= 10) {
    warnings.push({
      message:
        "La tasa mensual equivalente supera el 10 %: verifica que corresponda a un crédito de consumo y no a microcrédito, donde las tasas suelen ser más altas.",
      severity: "warning",
    });
  }

  const tabla = construirTablaAmortizacion({
    monto: new Decimal(input.monto),
    tasaPeriodica: tasaMensual,
    meses: input.plazoMeses,
    modalidad: input.modalidad,
    seguroPorcentajeSaldo: factorDesdePorcentaje(input.seguroVidaPorcentaje),
    seguroValorFijo: new Decimal(input.seguroMensual),
  });

  if (!tabla) {
    return resultadoNoCalculable(
      "Con esta tasa y este monto la cuota calculada no alcanza a cubrir los intereses. Ajusta el monto, el plazo o la tasa.",
    );
  }

  const primera = tabla.filas[0];
  const ultima = tabla.filas[tabla.filas.length - 1];
  const tasaMensualPct = porcentajeDesdeFactor(tasaMensual);
  const tasaEAEquivalente = porcentajeDesdeFactor(
    new Decimal(1).plus(tasaMensual).pow(12).minus(1),
  );
  const tieneSeguros = tabla.totalSeguros > 0;

  notas.push(
    `Tasa mensual equivalente aplicada: ${tasaMensualPct.toFixed(4)} % (EA equivalente: ${tasaEAEquivalente.toFixed(4)} %).`,
  );
  if (input.tipoTasa !== "periodica-mensual") {
    notas.push(
      "Conversión de tasas: efectiva anual → (1 + EA)^(1/12) − 1; nominal anual → nominal ÷ n y luego (1 + i_per)^(n/12) − 1.",
    );
  }
  if (tieneSeguros) {
    notas.push(
      "Los seguros son opcionales y se suman a la cuota; no amortizan capital del crédito. El seguro de vida se calcula como porcentaje del saldo insoluto.",
    );
  }

  const cuotaFija = input.modalidad === "cuota-fija";
  const headline: CalcResult["headline"] = [
    {
      label: cuotaFija ? "Cuota mensual" : "Primera cuota",
      value: primera.totalCuota,
      format: "currency",
      emphasis: "primary",
      hint: tieneSeguros ? `Incluye ${formatCop(primera.seguro)} de seguros` : undefined,
    },
    {
      label: "Total de intereses",
      value: tabla.totalIntereses,
      format: "currency",
      emphasis: "neutral",
    },
    {
      label: "Total a pagar",
      value: tabla.totalPagado,
      format: "currency",
      emphasis: "neutral",
    },
  ];

  const breakdown: CalcResult["breakdown"] = [
    { label: "Monto financiado", value: input.monto, format: "currency" },
    {
      label: "Plazo",
      value: input.plazoMeses,
      format: "number",
      note: `${input.plazoMeses} ${input.plazoMeses === 1 ? "mes" : "meses"}`,
    },
    {
      label: "Tasa mensual equivalente",
      value: Number(tasaMensualPct.toFixed(4)),
      format: "percent",
    },
    {
      label: "Tasa efectiva anual equivalente",
      value: Number(tasaEAEquivalente.toFixed(4)),
      format: "percent",
    },
  ];

  if (cuotaFija) {
    breakdown.push(
      {
        label: "Cuota mensual del crédito",
        value: primera.cuota,
        format: "currency",
      },
      {
        label: "Cuota con seguros",
        value: primera.totalCuota,
        format: "currency",
        note: tieneSeguros ? "Incluye los seguros opcionales." : "Sin seguros.",
      },
    );
  } else {
    breakdown.push(
      {
        label: "Abono mensual a capital",
        value: tabla.abonoConstante ?? 0,
        format: "currency",
      },
      { label: "Primera cuota", value: primera.cuota, format: "currency" },
      {
        label: "Última cuota (ajuste)",
        value: ultima.cuota,
        format: "currency",
        note: "La última cuota ajusta el saldo a cero.",
      },
    );
  }

  breakdown.push({
    label: "Total intereses",
    value: tabla.totalIntereses,
    format: "currency",
  });
  if (tieneSeguros) {
    breakdown.push({
      label: "Total seguros",
      value: tabla.totalSeguros,
      format: "currency",
    });
  }
  breakdown.push({
    label: "Total pagado",
    value: tabla.totalPagado,
    format: "currency",
    total: true,
  });

  return {
    headline,
    breakdown,
    notes: notas,
    warnings,
    summary: `Crédito de ${formatCop(input.monto)} a ${input.plazoMeses} meses: ${cuotaFija ? `cuota de ${formatCop(primera.totalCuota)}` : `primera cuota de ${formatCop(primera.totalCuota)} y última de ${formatCop(ultima.cuota)}`} · intereses ${formatCop(tabla.totalIntereses)} · total ${formatCop(tabla.totalPagado)}.`,
  };
}

export const prestamosCalculator: CalculatorDefinition<Input> = {
  slug: "prestamos",
  category: "financiera",
  name: "Calculadora de préstamos",
  shortDescription:
    "Calcula la cuota mensual, los intereses y el total a pagar de un crédito.",
  intro:
    "Simula un crédito de consumo o libre inversión y conoce cuánto pagarás cada mes. La calculadora soporta cuota fija (anualidad vencida) y abono constante a capital, acepta tasas efectivas anuales, nominales anuales con capitalización y periódicas mensuales, y permite incluir seguros opcionales.",
  heading: "Calculadora de préstamos en Colombia",
  icon: "Banknote",
  engineKey: "loan",
  fields: [
    {
      name: "monto",
      label: "Monto del crédito",
      type: "currency",
      required: true,
      defaultValue: 10000000,
      placeholder: "10.000.000",
      help: "Valor que te desembolsan antes de intereses y seguros.",
    },
    {
      name: "tasa",
      label: "Tasa de interés",
      type: "percent",
      required: true,
      defaultValue: 24,
      min: -100,
      max: 1000,
      step: 0.01,
      help: "Se interpreta según el tipo de tasa que elijas (por ejemplo, 24 para 24 % EA).",
    },
    {
      name: "tipoTasa",
      label: "Tipo de tasa",
      type: "select",
      required: true,
      defaultValue: "efectiva-anual",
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
      help: "Frecuencia con la que se capitaliza la tasa nominal anual.",
    },
    {
      name: "plazoMeses",
      label: "Plazo en meses",
      type: "integer",
      required: true,
      defaultValue: 36,
      min: 1,
      max: MAX_MESES_PRESTAMO,
      step: 1,
      help: "Número de cuotas mensuales del crédito.",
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
    {
      name: "seguroVidaPorcentaje",
      label: "Seguro de vida (% mensual del saldo)",
      type: "percent",
      advanced: true,
      defaultValue: 0,
      min: 0,
      max: 10,
      step: 0.01,
      help: "Opcional. Se cobra sobre el saldo insoluto de cada mes.",
    },
    {
      name: "seguroMensual",
      label: "Otros seguros (valor mensual)",
      type: "currency",
      advanced: true,
      defaultValue: 0,
      min: 0,
      help: "Opcional. Valor fijo mensual que se suma a cada cuota.",
    },
  ],
  schema: inputSchema,
  params: [],
  calculate,
  formulas: [
    {
      title: "Cuota fija (anualidad vencida)",
      expression: "cuota = P × i ÷ (1 − (1 + i)^−n)",
      explanation:
        "P es el monto, i la tasa efectiva mensual y n el número de meses. Con i = 0, la cuota es P ÷ n.",
    },
    {
      title: "Interés del periodo",
      expression: "interés = saldo insoluto × i",
      explanation:
        "Cada mes el interés se calcula sobre el saldo pendiente, no sobre el monto original.",
    },
    {
      title: "Abono constante a capital",
      expression: "abono = P ÷ n;  cuota = abono + saldo × i",
      explanation:
        "El capital se abona en partes iguales; la cuota disminuye con el saldo.",
    },
    {
      title: "Equivalencia de tasas",
      expression: "i_mensual = (1 + EA)^(1/12) − 1;  i_nominal = nominal ÷ capitalización",
      explanation:
        "La tasa efectiva anual se convierte a periódica con raíz; la nominal se reparte entre las capitalizaciones del año.",
    },
  ],
  examples: [
    {
      title: "Crédito de 1.000.000 a 12 meses con 2 % mensual",
      inputs: {
        monto: 1000000,
        tasa: 2,
        tipoTasa: "periodica-mensual",
        plazoMeses: 12,
        modalidad: "cuota-fija",
      },
      result:
        "Cuota: $94.560 · Intereses: $134.715 · Total: $1.134.715",
      explanation:
        "1.000.000 × 0,02 ÷ (1 − 1,02^−12) = 94.559,60; redondeada al peso, con la última cuota ajustada al saldo.",
    },
    {
      title: "Crédito de 5.000.000 a 24 meses con 24 % EA",
      inputs: {
        monto: 5000000,
        tasa: 24,
        tipoTasa: "efectiva-anual",
        plazoMeses: 24,
        modalidad: "cuota-fija",
      },
      result:
        "Cuota: $258.663 · Intereses: $1.207.919 · Total: $6.207.919",
      explanation:
        "El 24 % EA equivale a 1,8088 % mensual; con 24 cuotas la anualidad da $258.663.",
    },
    {
      title: "Abono constante de 1.200.000 a 12 meses con 1,5 % mensual",
      inputs: {
        monto: 1200000,
        tasa: 1.5,
        tipoTasa: "periodica-mensual",
        plazoMeses: 12,
        modalidad: "abono-constante",
      },
      result:
        "Primera cuota: $118.000 · Última cuota: $101.500 · Intereses: $117.000",
      explanation:
        "Se abonan $100.000 de capital cada mes; el interés baja de $18.000 a $1.500.",
    },
  ],
  faqs: [
    {
      question: "¿Qué diferencia hay entre cuota fija y abono constante a capital?",
      answer:
        "En cuota fija pagas siempre el mismo valor y al inicio se abona poco capital. En abono constante abonas el mismo capital cada mes, así que la cuota empieza alta y baja con el tiempo. La cuota fija suele ser más cómoda para el presupuesto mensual.",
    },
    {
      question: "¿Cómo paso una tasa efectiva anual a mensual?",
      answer:
        "Con la fórmula (1 + EA)^(1/12) − 1. Por ejemplo, un 24 % EA equivale a 1,8088 % mensual. No se divide entre 12: eso solo aplica a tasas nominales.",
    },
    {
      question: "¿Por qué la última cuota es distinta a las demás?",
      answer:
        "Porque el interés y la cuota se redondean al peso en cada periodo. Para que la deuda cierre exactamente en cero, la última cuota se calcula sobre el saldo remanente y puede variar unos pesos.",
    },
    {
      question: "¿Los seguros hacen parte del crédito?",
      answer:
        "No. Los seguros se suman a la cuota como un costo adicional y no amortizan capital. El seguro de vida se calcula sobre el saldo insoluto; el valor fijo se suma igual cada mes.",
    },
    {
      question: "¿Qué pasa si pongo una tasa de 0 %?",
      answer:
        "La calculadora reparte el monto en partes iguales entre los meses, sin intereses. La última cuota ajusta el redondeo para que la suma de las cuotas sea exactamente el monto.",
    },
    {
      question: "¿Este resultado reemplaza la simulación del banco?",
      answer:
        "Es una estimación matemática. Los bancos pueden incluir seguros obligatorios, cuotas de manejo, comisiones y fechas de pago que cambian el valor final. Compara siempre con la oferta formal del crédito.",
    },
  ],
  sources: [
    {
      label: "Matemática financiera: anualidades y sistemas de amortización",
      normativeRef:
        "Fórmulas de valor del dinero en el tiempo (anualidad vencida y sistema francés). No aplica normativa colombiana específica.",
    },
    {
      label: "Superintendencia Financiera de Colombia",
      normativeRef:
        "Referencia conceptual sobre tasas efectivas y nominales en el sistema financiero colombiano.",
    },
  ],
  lastReviewedAt: "2026-12-03",
  related: [
    "simulador-de-cuotas",
    "amortizacion",
    "conversor-de-tasas",
    "interes-compuesto",
  ],
};
