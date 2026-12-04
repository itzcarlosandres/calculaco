import { z } from "zod";

import {
  compareCivil,
  diffDays,
  diffMonthsAndDays,
  isoToCivil,
  type CivilDate,
} from "@/lib/dates";
import { formatNumber } from "@/lib/format";
import { formatCop, roundPeso } from "@/lib/money";

import {
  blockedResult,
  gateParameters,
  type CalcContext,
  type CalcResult,
  type CalculatorDefinition,
  type ParamRequirement,
} from "../types";

/**
 * Intereses sobre cesantías (Colombia).
 *
 * Reglas del motor:
 * - Tasa del 12 % anual sobre el saldo de cesantías (parámetro
 *   `intereses-cesantias`), causada proporcionalmente a los días del periodo.
 * - Año comercial de 360 días: un saldo mantenido de enero 1 a diciembre 31
 *   causa exactamente el 12 % anual.
 * - Se pagan dentro del mes de enero del año siguiente (art. 99 de la Ley 50 de
 *   1990).
 * - Redondeo HALF_UP al peso.
 *
 * Unidades de los parámetros: `intereses-cesantias` en porcentaje anual
 * (12 = 12 %); el saldo está en pesos COP.
 */

const dateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Usa el formato AAAA-MM-DD");

const inputSchema = z.object({
  saldoCesantias: z.coerce.number().finite().min(0).max(1_000_000_000_000),
  fechaInicio: dateString,
  fechaFin: dateString,
});

type Input = z.infer<typeof inputSchema>;

const PARAM_REQUIREMENTS: ParamRequirement[] = [
  {
    key: "intereses-cesantias",
    label: "Interés anual sobre cesantías (%)",
    required: true,
  },
];

/** Días liquidables con año comercial de 360 días (meses de 30). */
function commercialDays(from: CivilDate, to: CivilDate): number {
  if (compareCivil(to, from) <= 0) return 0;
  const { months, days } = diffMonthsAndDays(from, to);
  return months * 30 + Math.min(days, 30);
}

function calculate(input: Input, context: CalcContext): CalcResult {
  const gate = gateParameters(PARAM_REQUIREMENTS, context);
  if (!gate.ok) {
    return blockedResult(
      [...gate.missing, ...gate.pending],
      "Los intereses sobre cesantías necesitan la tasa anual verificada en los parámetros legales.",
    );
  }

  const inicio = isoToCivil(input.fechaInicio);
  const fin = isoToCivil(input.fechaFin);
  if (compareCivil(fin, inicio) < 0) {
    return {
      headline: [],
      breakdown: [],
      notes: [],
      warnings: [
        {
          message:
            "La fecha final no puede ser anterior a la fecha inicial de causación.",
          severity: "danger",
        },
      ],
    };
  }

  const notes: string[] = [];
  const warnings: CalcResult["warnings"] = [];
  const tasa = context.valueOf("intereses-cesantias");

  if (input.saldoCesantias <= 0) {
    warnings.push({
      message:
        "No hay saldo de cesantías: los intereses causados son cero.",
      severity: "info",
    });
  }

  const diasCalendario = diffDays(inicio, fin);
  const diasCausacion = commercialDays(inicio, fin);
  if (diasCausacion === 0 && input.saldoCesantias > 0) {
    warnings.push({
      message:
        "El periodo de causación es de cero días: no se generan intereses.",
      severity: "info",
    });
  }

  const intereses = roundPeso(
    input.saldoCesantias * (tasa / 100) * (diasCausacion / 360),
  );

  const anioPago = fin.year + 1;
  const plazoPago = `dentro del mes de enero de ${anioPago}`;

  notes.push(
    `Los intereses se pagan ${plazoPago} (art. 99 de la Ley 50 de 1990).`,
    "Redondeo: el valor se calcula con precisión completa y se redondea HALF_UP al peso.",
    "Días de causación: año comercial de 360 días (meses de 30). Un saldo mantenido de enero 1 a diciembre 31 causa exactamente el 12 % anual; los días calendario se muestran como referencia.",
    "El cálculo asume un saldo constante durante el periodo. Si el saldo cambió (consignaciones, retiros o liquidaciones parciales), calcula cada tramo por separado y suma los resultados.",
    "El saldo de cesantías de años anteriores causa intereses cada año sobre el saldo vigente; este motor no reconstruye el historial de consignaciones.",
  );

  return {
    headline: [
      {
        label: "Intereses sobre cesantías",
        value: intereses,
        format: "currency",
        emphasis: "primary",
      },
      {
        label: `Tasa anual (${formatNumber(tasa, 2)} %)`,
        value: tasa,
        format: "percent",
      },
      { label: "Saldo de cesantías", value: input.saldoCesantias, format: "currency" },
    ],
    breakdown: [
      { label: "Saldo de cesantías", value: input.saldoCesantias, format: "currency" },
      {
        label: "Días de causación",
        value: diasCausacion,
        format: "days",
        note: `Días calendario entre las fechas: ${diasCalendario}.`,
      },
      { label: "Tasa anual", value: tasa, format: "percent" },
      {
        label: "Intereses causados",
        value: intereses,
        format: "currency",
        note: `Plazo de pago: ${plazoPago}.`,
        total: true,
      },
    ],
    notes,
    warnings,
    summary: `Intereses sobre cesantías: ${formatCop(input.saldoCesantias)} × ${formatNumber(tasa, 2)} % × ${formatNumber(diasCausacion, 0)} ÷ 360 = ${formatCop(intereses)}.`,
  };
}

export const interesesDeCesantiasCalculator: CalculatorDefinition<Input> = {
  slug: "intereses-de-cesantias",
  category: "laboral",
  name: "Calculadora de intereses sobre cesantías",
  shortDescription:
    "Calcula los intereses del 12 % anual sobre el saldo de cesantías, proporcional al periodo.",
  intro:
    "Calcula los intereses que genera el saldo de cesantías a la tasa legal del 12 % anual. Los intereses se causan por el tiempo en que el saldo permanece a favor del trabajador y se pagan dentro del mes de enero del año siguiente. La herramienta usa año comercial de 360 días para que un saldo mantenido de enero a diciembre cause exactamente el 12 % anual.",
  heading: "Calculadora de intereses sobre cesantías en Colombia",
  icon: "Percent",
  engineKey: "severance-interest",
  fields: [
    {
      name: "saldoCesantias",
      label: "Saldo de cesantías",
      type: "currency",
      required: true,
      defaultValue: 2_000_000,
      placeholder: "2.000.000",
      help: "Saldo sobre el cual se causan los intereses durante el periodo.",
    },
    {
      name: "fechaInicio",
      label: "Fecha inicial de causación",
      type: "date",
      required: true,
      defaultValue: "2026-01-01",
      help: "Normalmente el 1 de enero del año que se liquida.",
    },
    {
      name: "fechaFin",
      label: "Fecha final de causación",
      type: "date",
      required: true,
      defaultValue: "2026-12-31",
      help: "Normalmente el 31 de diciembre del año que se liquida.",
    },
  ],
  schema: inputSchema,
  params: PARAM_REQUIREMENTS,
  calculate,
  formulas: [
    {
      title: "Intereses sobre cesantías",
      expression: "intereses = saldo × tasa_anual ÷ 100 × días_causación ÷ 360",
      explanation:
        "La tasa legal es del 12 % anual. Con año comercial de 360 días, un saldo constante durante todo el año causa exactamente el 12 %.",
    },
    {
      title: "Plazo de pago",
      expression: "pago dentro del mes de enero del año siguiente",
      explanation:
        "El empleador debe pagar los intereses causados en el año anterior dentro del mes de enero siguiente (art. 99 de la Ley 50 de 1990).",
    },
  ],
  examples: [
    {
      title: "Saldo de 2.000.000 durante todo el año",
      inputs: {
        saldoCesantias: 2_000_000,
        fechaInicio: "2026-01-01",
        fechaFin: "2026-12-31",
      },
      result: "Intereses: 240.000",
      explanation:
        "2.000.000 × 12 % × 360 ÷ 360 = 240.000. El saldo se mantiene de enero a diciembre, por lo que causa el año completo.",
    },
    {
      title: "Saldo de 2.000.000 durante tres meses",
      inputs: {
        saldoCesantias: 2_000_000,
        fechaInicio: "2026-01-01",
        fechaFin: "2026-04-01",
      },
      result: "Intereses: 60.000",
      explanation:
        "90 días de causación: 2.000.000 × 12 % × 90 ÷ 360 = 60.000.",
    },
  ],
  faqs: [
    {
      question: "¿Cuál es la tasa de intereses sobre cesantías?",
      answer:
        "El 12 % anual sobre el saldo de cesantías, según el art. 99 de la Ley 50 de 1990. La tasa se toma del parámetro legal verificado; si está pendiente, la calculadora se bloquea en lugar de suponerla.",
    },
    {
      question: "¿Cuándo se pagan los intereses sobre cesantías?",
      answer:
        "Dentro del mes de enero del año siguiente al de la causación. Por eso los intereses causados en 2026 se pagan a más tardar en enero de 2027.",
    },
    {
      question: "¿Los intereses se calculan sobre las cesantías de todos los años?",
      answer:
        "Se calculan sobre el saldo de cesantías vigente. Si el saldo cambió durante el periodo (nuevas consignaciones o retiros), debes calcular cada tramo con su saldo y sumar los resultados; esta herramienta asume un saldo constante.",
    },
    {
      question: "¿Quién paga los intereses si las cesantías están en un fondo?",
      answer:
        "Cuando las cesantías están consignadas en un fondo, el fondo reconoce y paga los intereses sobre el saldo administrado. Si el empleador está autorizado para liquidar directamente, los paga el empleador. La fórmula y la tasa son las mismas.",
    },
    {
      question: "¿Por qué se usa un año de 360 días?",
      answer:
        "Porque la causación de prestaciones se liquida por meses comerciales de 30 días. Así, un saldo mantenido de enero 1 a diciembre 31 genera exactamente 12 %, sin diferencias por años bisiestos.",
    },
  ],
  sources: [
    {
      label: "Ley 50 de 1990",
      normativeRef:
        "Art. 99: intereses sobre cesantías del 12 % anual, pagaderos dentro del mes de enero del año siguiente.",
    },
    {
      label: "Código Sustantivo del Trabajo",
      normativeRef: "Art. 249: régimen general de cesantías.",
    },
  ],
  lastReviewedAt: "2026-12-03",
  related: ["cesantias", "liquidacion-laboral", "prima-de-servicios", "vacaciones"],
};
