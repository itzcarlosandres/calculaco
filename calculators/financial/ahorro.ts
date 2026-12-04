import Decimal from "decimal.js";
import { z } from "zod";

import { formatCop } from "@/lib/money";

import {
  type CalcResult,
  type CalcWarning,
  type CalculatorDefinition,
} from "../types";
import {
  MAX_MESES_PRESTAMO,
  PERIODOS_CAPITALIZACION,
  convertirATasaMensual,
  pesosDesdeDecimal,
  porcentajeDesdeFactor,
  resultadoNoCalculable,
} from "./shared";

/**
 * Calculadora de ahorro (ahorro programado con aportes mensuales).
 *
 * Matemática: valor futuro de una anualidad vencida más el capital inicial
 * capitalizado.
 *
 *   F = C₀ × (1 + i)^n + A × ((1 + i)^n − 1) ÷ i
 *
 * donde `i` es la tasa efectiva mensual derivada de la tasa ingresada y `n` el
 * número de meses. Los aportes se consignan al final de cada mes y desde ese
 * momento generan intereses. Con i = 0, F = C₀ + A × n.
 */

const tipoTasaSchema = z.enum([
  "efectiva-anual",
  "nominal-anual",
  "periodica-mensual",
]);

const inputSchema = z.object({
  aporteInicial: z.coerce.number().finite().min(0).max(1_000_000_000_000).default(0),
  aporteMensual: z.coerce.number().finite().min(0).max(1_000_000_000).default(500000),
  tasa: z.coerce.number().finite().min(-100).max(1_000),
  tipoTasa: tipoTasaSchema.default("efectiva-anual"),
  plazoMeses: z.coerce
    .number()
    .int()
    .min(0)
    .max(MAX_MESES_PRESTAMO)
    .default(24),
});

type Input = z.infer<typeof inputSchema>;

function calculate(input: Input): CalcResult {
  const warnings: CalcWarning[] = [];

  if (input.aporteInicial === 0 && input.aporteMensual === 0) {
    return {
      headline: [
        {
          label: "Monto final ahorrado",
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
            "No hay aporte inicial ni aporte mensual: el ahorro final será cero. Ingresa algún monto para simular.",
          severity: "info",
        },
      ],
    };
  }

  if (input.plazoMeses < 1) {
    return resultadoNoCalculable(
      "El plazo debe ser de al menos 1 mes para acumular aportes.",
    );
  }

  const tasaMensual = convertirATasaMensual({
    tasaPorcentaje: input.tasa,
    tipoTasa: input.tipoTasa,
    capitalizacion: "mensual",
  });

  if (!tasaMensual) {
    return resultadoNoCalculable(
      "La tasa ingresada no permite una conversión válida a tasa mensual. Revisa el tipo de tasa.",
    );
  }

  if (input.tasa === 0) {
    warnings.push({
      message:
        "La tasa es 0 %: el monto final será la suma del aporte inicial y de todos los aportes mensuales, sin intereses.",
      severity: "info",
    });
  } else if (input.tasa < 0) {
    warnings.push({
      message:
        "La tasa es negativa: el ahorro pierde poder adquisitivo con el tiempo. La simulación es válida, pero revisa si el dato es correcto.",
      severity: "warning",
    });
  }

  const meses = input.plazoMeses;
  const aporteInicial = new Decimal(input.aporteInicial);
  const aporteMensual = new Decimal(input.aporteMensual);

  const factorCrecimiento = new Decimal(1).plus(tasaMensual).pow(meses);
  const capitalInicialFinal = aporteInicial.mul(factorCrecimiento);
  const valorFuturoAportes = tasaMensual.isZero()
    ? aporteMensual.mul(meses)
    : aporteMensual
        .mul(factorCrecimiento.minus(1))
        .div(tasaMensual);

  const finalExacto = capitalInicialFinal.plus(valorFuturoAportes);
  const totalAportadoExacto = aporteInicial.plus(aporteMensual.mul(meses));

  const montoFinal = pesosDesdeDecimal(finalExacto);
  const totalAportado = pesosDesdeDecimal(totalAportadoExacto);
  const intereses = montoFinal - totalAportado;

  const notas = [
    "Los aportes se consignan al final de cada mes; por eso el primero gana un mes menos de interés que el aporte inicial.",
    "El monto final y el total aportado se redondean HALF_UP al peso; la diferencia de un peso con la suma exacta es normal.",
    `Tasa efectiva mensual aplicada: ${porcentajeDesdeFactor(tasaMensual).toFixed(4)} % (EA equivalente: ${(((1 + tasaMensual.toNumber()) ** 12 - 1) * 100).toFixed(4)} %).`,
  ];

  if (input.tipoTasa === "nominal-anual") {
    notas.push(
      `La tasa nominal anual se reparte en ${PERIODOS_CAPITALIZACION.mensual} capitalizaciones mensuales (nominal ÷ 12).`,
    );
  }

  return {
    headline: [
      {
        label: "Monto final ahorrado",
        value: montoFinal,
        format: "currency",
        emphasis: "primary",
      },
      {
        label: "Intereses ganados",
        value: intereses,
        format: "currency",
        emphasis: intereses >= 0 ? "positive" : "warning",
      },
      {
        label: "Total aportado",
        value: totalAportado,
        format: "currency",
        emphasis: "neutral",
      },
    ],
    breakdown: [
      { label: "Aporte inicial", value: input.aporteInicial, format: "currency" },
      {
        label: "Aporte mensual",
        value: input.aporteMensual,
        format: "currency",
        note: `${meses} ${meses === 1 ? "mes" : "meses"}`,
      },
      { label: "Total aportado", value: totalAportado, format: "currency" },
      { label: "Intereses ganados", value: intereses, format: "currency" },
      {
        label: "Monto final",
        value: montoFinal,
        format: "currency",
        total: true,
      },
    ],
    notes: notas,
    warnings,
    summary: `Ahorrando ${formatCop(input.aporteMensual)} al mes ${input.aporteInicial > 0 ? `más ${formatCop(input.aporteInicial)} iniciales ` : ""}al ${input.tasa} % durante ${meses} meses obtienes ${formatCop(montoFinal)} (aportaste ${formatCop(totalAportado)}).`,
  };
}

export const ahorroCalculator: CalculatorDefinition<Input> = {
  slug: "ahorro",
  category: "financiera",
  name: "Calculadora de ahorro",
  shortDescription:
    "Proyecta cuánto acumularás con aportes mensuales y una tasa de interés.",
  intro:
    "Calcula el monto final de un ahorro programado con aportes mensuales. Ingresa el aporte inicial (si lo hay), el aporte mensual, la tasa y el plazo: la herramienta proyecta el interés compuesto y te muestra cuánto aportaste y cuánto ganaste.",
  heading: "Calculadora de ahorro programado",
  icon: "PiggyBank",
  engineKey: "savings",
  fields: [
    {
      name: "aporteInicial",
      label: "Aporte inicial",
      type: "currency",
      advanced: true,
      defaultValue: 0,
      min: 0,
      help: "Opcional. Monto con el que abres el ahorro.",
    },
    {
      name: "aporteMensual",
      label: "Aporte mensual",
      type: "currency",
      required: true,
      defaultValue: 500000,
      placeholder: "500.000",
      help: "Valor que consignas cada mes.",
    },
    {
      name: "tasa",
      label: "Tasa de interés",
      type: "percent",
      required: true,
      defaultValue: 12,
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
      defaultValue: "efectiva-anual",
      options: [
        { value: "efectiva-anual", label: "Efectiva anual (EA)" },
        { value: "nominal-anual", label: "Nominal anual (capitalización mensual)" },
        { value: "periodica-mensual", label: "Periódica mensual" },
      ],
    },
    {
      name: "plazoMeses",
      label: "Plazo en meses",
      type: "integer",
      required: true,
      defaultValue: 24,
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
      title: "Monto final del ahorro",
      expression: "F = C₀ × (1 + i)^n + A × ((1 + i)^n − 1) ÷ i",
      explanation:
        "C₀ es el aporte inicial, A el aporte mensual, i la tasa efectiva mensual y n el número de meses.",
    },
    {
      title: "Total aportado",
      expression: "total = C₀ + A × n",
      explanation:
        "Es el dinero que salió de tu bolsillo, sin contar intereses.",
    },
    {
      title: "Tasa mensual desde la efectiva anual",
      expression: "i = (1 + EA)^(1/12) − 1",
      explanation:
        "Con tasa nominal anual se usa nominal ÷ 12; nunca se divide una tasa efectiva.",
    },
  ],
  examples: [
    {
      title: "500.000 mensuales al 12 % EA durante 12 meses",
      inputs: {
        aporteMensual: 500000,
        tasa: 12,
        tipoTasa: "efectiva-anual",
        plazoMeses: 12,
      },
      result: "Monto final: $6.323.249 · Aportado: $6.000.000",
      explanation:
        "La tasa mensual equivalente es 0,9489 %; el valor futuro de los 12 aportes es 6.323.249.",
    },
    {
      title: "1.000.000 inicial y 200.000 mensuales al 1 % mensual",
      inputs: {
        aporteInicial: 1000000,
        aporteMensual: 200000,
        tasa: 1,
        tipoTasa: "periodica-mensual",
        plazoMeses: 12,
      },
      result: "Monto final: $3.663.326 · Aportado: $3.400.000",
      explanation:
        "1.000.000 × 1,01^12 = 1.126.825 más el valor futuro de 200.000 mensuales (2.536.501).",
    },
    {
      title: "300.000 mensuales al 0 % durante 12 meses",
      inputs: {
        aporteMensual: 300000,
        tasa: 0,
        tipoTasa: "efectiva-anual",
        plazoMeses: 12,
      },
      result: "Monto final: $3.600.000 · Intereses: $0",
      explanation: "300.000 × 12 = 3.600.000, sin intereses.",
    },
  ],
  faqs: [
    {
      question: "¿Los aportes generan intereses desde el primer mes?",
      answer:
        "Se asume que cada aporte se consigna al final del mes, así que el primer aporte gana 11 meses de interés cuando el plazo es de un año. Si tu banco los consigna al inicio, el resultado será un poco mayor.",
    },
    {
      question: "¿Qué diferencia hay con el interés compuesto?",
      answer:
        "Son la misma matemática. El interés compuesto hace énfasis en un capital inicial y el ahorro en los aportes periódicos; esta calculadora combina ambos si ingresas un aporte inicial.",
    },
    {
      question: "¿La tasa de ahorro puede ser negativa?",
      answer:
        "Sí, por ejemplo en un escenario de tasas reales negativas. La calculadora muestra la pérdida y te advierte que el monto final será menor que lo aportado.",
    },
    {
      question: "¿Incluye rendimientos de CDT o cuentas de ahorro reales?",
      answer:
        "No. Es una proyección matemática con la tasa que ingreses. Los productos financieros pueden tener tasas variables, retenciones y comisiones que cambian el resultado.",
    },
    {
      question: "¿Qué pasa si el plazo es de un solo mes?",
      answer:
        "El monto final será el aporte inicial más el aporte mensual, sin intereses adicionales, porque el aporte se consigna al final del mes.",
    },
  ],
  sources: [
    {
      label: "Matemática financiera: valor futuro de anualidades",
      normativeRef:
        "Fórmula del valor futuro de una anualidad vencida. No aplica normativa colombiana específica.",
    },
    {
      label: "Superintendencia Financiera de Colombia",
      normativeRef:
        "Referencia conceptual sobre tasas de interés de captación y rendimientos.",
    },
  ],
  lastReviewedAt: "2026-12-03",
  related: ["interes-compuesto", "rentabilidad", "inflacion", "prestamos"],
};
