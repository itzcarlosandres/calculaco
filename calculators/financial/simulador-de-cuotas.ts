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
  TIPO_TASA_LABELS,
  construirTablaAmortizacion,
  convertirATasaMensual,
  porcentajeDesdeFactor,
  resultadoNoCalculable,
} from "./shared";

/**
 * Simulador de cuotas: compara la cuota mensual y el costo total para tres
 * plazos distintos con la misma tasa y el mismo monto.
 *
 * Usa exactamente la misma matemática que `prestamos` (anualidad vencida con
 * cuota fija) para que ambos resultados sean consistentes: el interés se
 * redondea al peso por periodo y la última cuota ajusta el saldo a cero.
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

const inputSchema = z.object({
  monto: z.coerce.number().finite().min(0).max(1_000_000_000_000),
  tasa: z.coerce.number().finite().min(-100).max(1_000),
  tipoTasa: tipoTasaSchema.default("efectiva-anual"),
  capitalizacion: capitalizacionSchema.default("mensual"),
  plazoA: z.coerce.number().int().min(0).max(MAX_MESES_PRESTAMO).default(12),
  plazoB: z.coerce.number().int().min(0).max(MAX_MESES_PRESTAMO).default(24),
  plazoC: z.coerce.number().int().min(0).max(MAX_MESES_PRESTAMO).default(36),
});

type Input = z.infer<typeof inputSchema>;

type Escenario = {
  plazoMeses: number;
  cuota: number;
  totalIntereses: number;
  totalPagado: number;
};

function calculate(input: Input): CalcResult {
  const warnings: CalcWarning[] = [];

  if (input.monto === 0) {
    warnings.push({
      message:
        "El monto es cero: todas las cuotas serán cero. Ingresa un monto mayor para comparar plazos.",
      severity: "info",
    });
  }

  if (input.tasa < 0) {
    return resultadoNoCalculable(
      "La tasa de interés no puede ser negativa. Revisa el valor antes de comparar plazos.",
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

  const plazos = [input.plazoA, input.plazoB, input.plazoC];
  const escenarios: Escenario[] = [];

  for (const plazoMeses of plazos) {
    if (plazoMeses < 1) {
      warnings.push({
        message:
          "Se ignoró un plazo de 0 meses: el crédito necesita al menos una cuota mensual.",
        severity: "warning",
      });
      continue;
    }

    const tabla = construirTablaAmortizacion({
      monto: new Decimal(input.monto),
      tasaPeriodica: tasaMensual,
      meses: plazoMeses,
      modalidad: "cuota-fija",
    });

    if (!tabla || tabla.cuotaFijaCredito === null) {
      warnings.push({
        message: `No fue posible calcular el escenario a ${plazoMeses} meses con la tasa ingresada.`,
        severity: "warning",
      });
      continue;
    }

    escenarios.push({
      plazoMeses,
      cuota: tabla.cuotaFijaCredito,
      totalIntereses: tabla.totalIntereses,
      totalPagado: tabla.totalPagado,
    });
  }

  if (escenarios.length === 0) {
    return resultadoNoCalculable(
      "Ninguno de los plazos ingresados permite construir una tabla de pagos. Usa plazos de 1 mes o más.",
    );
  }

  if (input.tasa === 0) {
    warnings.push({
      message:
        "La tasa es 0 %: la cuota solo reparte el monto entre los meses, sin intereses.",
      severity: "info",
    });
  }

  const notas = [
    "Compara el mismo monto y la misma tasa: solo cambia el número de cuotas.",
    "La cuota se calcula con la fórmula de la anualidad vencida y se redondea HALF_UP al peso; la última cuota ajusta el saldo a cero.",
    `Tasa mensual equivalente aplicada: ${porcentajeDesdeFactor(tasaMensual).toFixed(4)} %.`,
  ];

  const headline: CalcResult["headline"] = escenarios.map((escenario) => ({
    label: `Cuota a ${escenario.plazoMeses} meses`,
    value: escenario.cuota,
    format: "currency" as const,
    emphasis: escenario === escenarios[0] ? ("primary" as const) : ("neutral" as const),
    hint: `Intereses: ${formatCop(escenario.totalIntereses)}`,
  }));

  const breakdown: CalcResult["breakdown"] = escenarios.map((escenario) => ({
    label: `Plazo de ${escenario.plazoMeses} meses`,
    value: escenario.cuota,
    format: "currency",
    note: `Intereses ${formatCop(escenario.totalIntereses)} · Total ${formatCop(escenario.totalPagado)}`,
  }));

  const chart: CalcResult["chart"] = {
    type: "bar",
    labels: escenarios.map((escenario) => `${escenario.plazoMeses} meses`),
    series: [
      {
        name: "Cuota mensual",
        data: escenarios.map((escenario) => escenario.cuota),
      },
    ],
    valueFormat: "currency",
    caption:
      "Cuota mensual estimada para cada plazo con la misma tasa y el mismo monto.",
  };

  return {
    headline,
    breakdown,
    chart,
    notes: notas,
    warnings,
    summary: `Simulación de ${formatCop(input.monto)}: ${escenarios
      .map(
        (escenario) =>
          `${escenario.plazoMeses} meses → ${formatCop(escenario.cuota)}/mes`,
      )
      .join(" · ")}.`,
  };
}

export const simuladorDeCuotasCalculator: CalculatorDefinition<Input> = {
  slug: "simulador-de-cuotas",
  category: "financiera",
  name: "Simulador de cuotas",
  shortDescription:
    "Compara la cuota mensual de un crédito en tres plazos distintos.",
  intro:
    "Descubre cuánto pagarías cada mes según el plazo del crédito. Ingresa el monto, la tasa y tres plazos alternativos, y compara la cuota mensual junto con el total de intereses de cada opción. Un plazo más largo baja la cuota pero encarece el crédito.",
  heading: "Simulador de cuotas de crédito",
  icon: "Calculator",
  engineKey: "installment-simulator",
  fields: [
    {
      name: "monto",
      label: "Monto del crédito",
      type: "currency",
      required: true,
      defaultValue: 3000000,
      placeholder: "3.000.000",
      help: "Valor que vas a financiar.",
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
      help: "Se interpreta según el tipo de tasa que elijas.",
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
    },
    {
      name: "plazoA",
      label: "Plazo opción 1 (meses)",
      type: "integer",
      required: true,
      defaultValue: 12,
      min: 1,
      max: MAX_MESES_PRESTAMO,
      step: 1,
    },
    {
      name: "plazoB",
      label: "Plazo opción 2 (meses)",
      type: "integer",
      required: true,
      defaultValue: 24,
      min: 1,
      max: MAX_MESES_PRESTAMO,
      step: 1,
    },
    {
      name: "plazoC",
      label: "Plazo opción 3 (meses)",
      type: "integer",
      required: true,
      defaultValue: 36,
      min: 1,
      max: MAX_MESES_PRESTAMO,
      step: 1,
    },
  ],
  schema: inputSchema,
  params: [],
  calculate,
  formulas: [
    {
      title: "Cuota fija de cada escenario",
      expression: "cuota = P × i ÷ (1 − (1 + i)^−n)",
      explanation:
        "La misma fórmula de anualidad vencida se aplica a cada plazo n con la tasa mensual i.",
    },
    {
      title: "Costo total del crédito",
      expression: "total = cuota × n;  intereses = total − P",
      explanation:
        "Al comparar plazos se ve cómo una cuota menor puede significar más intereses pagados.",
    },
    {
      title: "Conversión de la tasa",
      expression: "i_mensual = (1 + EA)^(1/12) − 1",
      explanation:
        "Si la tasa es efectiva anual; una tasa nominal se reparte según su capitalización.",
    },
  ],
  examples: [
    {
      title: "3.000.000 al 1,5 % mensual en 12, 24 y 36 meses",
      inputs: {
        monto: 3000000,
        tasa: 1.5,
        tipoTasa: "periodica-mensual",
        plazoA: 12,
        plazoB: 24,
        plazoC: 36,
      },
      result:
        "12 meses: $275.040 · 24 meses: $149.772 · 36 meses: $108.457",
      explanation:
        "Con cuota fija, duplicar el plazo reduce la cuota pero aumenta los intereses totales.",
    },
    {
      title: "3.000.000 con 24 % EA a 12, 24 y 36 meses",
      inputs: {
        monto: 3000000,
        tasa: 24,
        tipoTasa: "efectiva-anual",
        plazoA: 12,
        plazoB: 24,
        plazoC: 36,
      },
      result:
        "12 meses: $283.703 · 24 meses: $159.254 · 36 meses: $117.762",
      explanation:
        "El 24 % EA equivale a 1,8088 % mensual; las cuotas se comparan con la misma tasa.",
    },
    {
      title: "1.000.000 al 2 % mensual a 6, 12 y 18 meses",
      inputs: {
        monto: 1000000,
        tasa: 2,
        tipoTasa: "periodica-mensual",
        plazoA: 6,
        plazoB: 12,
        plazoC: 18,
      },
      result:
        "6 meses: $179.020 · 12 meses: $94.560 · 18 meses: $66.716",
      explanation: "Con menos cuotas la cuota sube, pero pagas menos intereses.",
    },
  ],
  faqs: [
    {
      question: "¿Qué plazo me conviene?",
      answer:
        "Depende de tu flujo de caja: un plazo corto sube la cuota pero reduce los intereses totales; un plazo largo alivia el pago mensual pero encarece el crédito. Compara siempre la cuota y el total pagado.",
    },
    {
      question: "¿La simulación incluye seguros y comisiones?",
      answer:
        "No. Esta comparación muestra solo capital e intereses. Los seguros obligatorios, cuotas de manejo y otros cobros del banco se suman aparte y pueden cambiar la cuota final.",
    },
    {
      question: "¿Puedo poner el mismo plazo dos veces?",
      answer:
        "Sí, la herramienta no lo impide, pero no aporta información nueva. Para comparar usa plazos distintos, por ejemplo 12, 24 y 36 meses.",
    },
    {
      question: "¿Por qué las cuotas no coinciden exactamente con la división del monto?",
      answer:
        "Porque el crédito genera intereses: la cuota incluye una parte de interés que se calcula sobre el saldo insoluto. Solo con tasa 0 % la cuota sería el monto dividido entre los meses.",
    },
    {
      question: "¿Qué significa la tasa efectiva anual?",
      answer:
        "Es la tasa que, capitalizada, produce el mismo rendimiento o costo en un año. Para comparar con la cuota mensual se convierte con (1 + EA)^(1/12) − 1.",
    },
  ],
  sources: [
    {
      label: "Matemática financiera: anualidades vencidas",
      normativeRef:
        "Fórmula de la anualidad para comparar escenarios de plazo. No aplica normativa colombiana específica.",
    },
    {
      label: "Superintendencia Financiera de Colombia",
      normativeRef:
        "Referencia conceptual sobre tasas de interés y costos de los créditos.",
    },
  ],
  lastReviewedAt: "2026-12-03",
  related: ["prestamos", "amortizacion", "conversor-de-tasas"],
};
