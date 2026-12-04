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
 * Liquidación laboral (Colombia).
 *
 * Convenciones del motor (documentadas también en `notes`):
 * - Días de servicio: año comercial de 360 días (meses de 30). Un año completo
 *   genera exactamente 30 días de cesantías, 30 de prima y 15 de vacaciones.
 *   Los días calendario se muestran solo como referencia.
 * - Auxilio de transporte: entra en la base de cesantías y prima, no en
 *   vacaciones ni en indemnización.
 * - Redondeo: cada concepto se redondea HALF_UP al peso; el total suma los
 *   conceptos ya redondeados.
 * - Intereses sobre cesantías: solo sobre las cesantías causadas en el periodo
 *   liquidado (no se reconstruye el saldo de años anteriores).
 * - Indemnización: art. 64 del CST (modificado por la Ley 789 de 2002, art. 28).
 * - Salario: se asume fijo durante el periodo; para salario variable debe
 *   ingresarse el promedio del último año (limitación explícita).
 *
 * Unidades de los parámetros: los monetarios están en pesos COP; los días en
 * días de salario; `intereses-cesantias` en porcentaje anual (12 = 12 %).
 */

const MOTIVOS = [
  "renuncia",
  "mutuo-acuerdo",
  "despido-sin-justa-causa",
  "despido-con-justa-causa",
] as const;

const TIPOS_CONTRATO = ["indefinido", "fijo", "obra"] as const;

const MOTIVO_LABELS: Record<(typeof MOTIVOS)[number], string> = {
  renuncia: "Renuncia voluntaria",
  "mutuo-acuerdo": "Mutuo acuerdo",
  "despido-sin-justa-causa": "Despido sin justa causa",
  "despido-con-justa-causa": "Despido con justa causa",
};

const TIPO_LABELS: Record<(typeof TIPOS_CONTRATO)[number], string> = {
  indefinido: "Término indefinido",
  fijo: "Término fijo",
  obra: "Por obra o labor",
};

const dateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Usa el formato AAAA-MM-DD");

const inputSchema = z.object({
  salarioMensual: z.coerce.number().finite().min(0).max(1_000_000_000_000),
  fechaIngreso: dateString,
  fechaRetiro: dateString,
  tipoContrato: z.enum(TIPOS_CONTRATO),
  motivo: z.enum(MOTIVOS),
  recibeAuxilioTransporte: z.enum(["si", "no"]).default("si"),
  fechaFinContrato: z.preprocess(
    (value) => (value === "" || value === null ? undefined : value),
    dateString.optional(),
  ),
});

type Input = z.infer<typeof inputSchema>;

const PARAM_REQUIREMENTS: ParamRequirement[] = [
  { key: "smmlv", label: "Salario mínimo mensual legal vigente (SMMLV)", required: true },
  { key: "auxilio-transporte", label: "Auxilio de transporte", required: true },
  {
    key: "auxilio-transporte-umbral-smmlv",
    label: "Umbral de SMMLV para el auxilio de transporte",
    required: true,
  },
  { key: "cesantias-dias", label: "Días de cesantías por año", required: true },
  { key: "prima-dias", label: "Días de prima de servicios por año", required: true },
  { key: "vacaciones-dias", label: "Días de vacaciones por año", required: true },
  { key: "intereses-cesantias", label: "Interés anual sobre cesantías (%)", required: true },
];

/** Días liquidables con año comercial de 360 días (meses de 30). */
function commercialDays(from: CivilDate, to: CivilDate): number {
  if (compareCivil(to, from) <= 0) return 0;
  const { months, days } = diffMonthsAndDays(from, to);
  return months * 30 + Math.min(days, 30);
}

function emptyResult(message: string): CalcResult {
  return {
    headline: [],
    breakdown: [],
    notes: [],
    warnings: [{ message, severity: "danger" }],
  };
}

function calculate(input: Input, context: CalcContext): CalcResult {
  const gate = gateParameters(PARAM_REQUIREMENTS, context);
  if (!gate.ok) {
    return blockedResult(
      [...gate.missing, ...gate.pending],
      "La liquidación laboral necesita parámetros legales verificados (SMMLV, auxilio de transporte, días de prestaciones, intereses y umbral del auxilio).",
    );
  }

  const salario = input.salarioMensual;
  if (salario <= 0) {
    return emptyResult(
      "El salario mensual debe ser mayor que cero para liquidar prestaciones sociales.",
    );
  }

  const ingreso = isoToCivil(input.fechaIngreso);
  const retiro = isoToCivil(input.fechaRetiro);
  if (compareCivil(retiro, ingreso) <= 0) {
    return emptyResult(
      "La fecha de retiro debe ser posterior a la fecha de ingreso para calcular la liquidación.",
    );
  }

  const notes: string[] = [];
  const warnings: CalcResult["warnings"] = [];

  const smmlv = context.valueOf("smmlv");
  const auxilioTransporte = context.valueOf("auxilio-transporte");
  const umbralAuxilio = context.valueOf("auxilio-transporte-umbral-smmlv");
  const cesantiasDias = context.valueOf("cesantias-dias");
  const primaDias = context.valueOf("prima-dias");
  const vacacionesDias = context.valueOf("vacaciones-dias");
  const tasaIntereses = context.valueOf("intereses-cesantias");

  const diasCalendario = diffDays(ingreso, retiro);
  const diasServicio = commercialDays(ingreso, retiro);

  if (diasServicio > 360 * 50) {
    warnings.push({
      message:
        "El periodo liquidado supera 50 años de servicio: verifica las fechas ingresadas.",
      severity: "warning",
    });
  }

  const limiteAuxilio = smmlv * umbralAuxilio;
  let auxilioAplicado = 0;
  if (input.recibeAuxilioTransporte === "si") {
    if (salario <= limiteAuxilio) {
      auxilioAplicado = auxilioTransporte;
    } else {
      warnings.push({
        message: `El auxilio de transporte no aplica: el salario supera el umbral de ${formatNumber(umbralAuxilio, 0)} SMMLV (${formatCop(limiteAuxilio)}).`,
        severity: "warning",
      });
    }
  }

  if (salario < smmlv) {
    warnings.push({
      message:
        "El salario ingresado es inferior al SMMLV del periodo: verifica el dato antes de usar la liquidación.",
      severity: "warning",
    });
  }

  const basePrestaciones = salario + auxilioAplicado;

  // Cesantías e intereses: art. 249 CST y art. 99 Ley 50 de 1990.
  const cesantias = roundPeso((basePrestaciones * cesantiasDias * diasServicio) / 10_800);
  const intereses = roundPeso(cesantias * (tasaIntereses / 100) * (diasServicio / 360));
  // Prima de servicios: art. 306 CST.
  const prima = roundPeso((basePrestaciones * primaDias * diasServicio) / 10_800);
  // Vacaciones: art. 186 CST (15 días hábiles por año; sin auxilio de transporte).
  const vacaciones = roundPeso((salario * vacacionesDias * diasServicio) / 10_800);

  // Indemnización: art. 64 CST (modificado por la Ley 789 de 2002, art. 28).
  const salarioDiario = salario / 30;
  let indemnizacion = 0;
  const indemnizacionAplica = input.motivo === "despido-sin-justa-causa";

  if (!indemnizacionAplica) {
    notes.push(
      "No hay indemnización: la renuncia, el mutuo acuerdo y el despido con justa causa no generan indemnización por terminación en los contratos cubiertos.",
    );
  } else if (input.tipoContrato === "indefinido") {
    const topeDiezSmmlv = smmlv * 10;
    const diasPrimerAnio = salario > topeDiezSmmlv ? 20 : 30;
    const diasPorAnioAdicional = salario > topeDiezSmmlv ? 15 : 20;
    const diasIndemnizacion =
      diasServicio <= 360
        ? diasPrimerAnio * (diasServicio / 360)
        : diasPrimerAnio +
          diasPorAnioAdicional * ((diasServicio - 360) / 360);
    indemnizacion = roundPeso(salarioDiario * diasIndemnizacion);
    notes.push(
      salario > topeDiezSmmlv
        ? "El salario supera 10 SMMLV: la indemnización usa 20 días por el primer año y 15 por cada año adicional (art. 64 CST)."
        : "Indemnización de contrato indefinido: 30 días por el primer año y 20 por cada año adicional, proporcional por fracción (art. 64 CST).",
    );
  } else if (input.tipoContrato === "fijo") {
    if (!input.fechaFinContrato) {
      warnings.push({
        message:
          "El contrato es a término fijo y no se indicó la fecha de terminación pactada: no es posible estimar la indemnización por los salarios faltantes.",
        severity: "warning",
      });
    } else {
      const finContrato = isoToCivil(input.fechaFinContrato);
      if (compareCivil(finContrato, retiro) <= 0) {
        warnings.push({
          message:
            "La fecha de terminación pactada no es posterior a la fecha de retiro: la indemnización por salarios faltantes es cero.",
          severity: "warning",
        });
      } else {
        const diasFaltantes = commercialDays(retiro, finContrato);
        indemnizacion = roundPeso(salarioDiario * diasFaltantes);
        notes.push(
          "Contrato a término fijo con despido sin justa causa: la indemnización equivale a los salarios del tiempo que faltaba para el vencimiento (art. 64 CST).",
        );
      }
    }
  } else {
    warnings.push({
      message:
        "Para contratos por obra o labor el valor de la indemnización depende del tiempo faltante de la obra y de la terminación: este motor no lo estima y muestra cero.",
      severity: "warning",
    });
  }

  const total = roundPeso(
    cesantias + intereses + prima + vacaciones + indemnizacion,
  );

  notes.push(
    "Redondeo: cada concepto se calcula con precisión completa y se redondea HALF_UP al peso; el total es la suma de los conceptos ya redondeados.",
    "Días de servicio: se usa año comercial de 360 días (meses de 30) para que un año completo genere exactamente 30 días de cesantías, 30 de prima y 15 de vacaciones. Los días calendario se muestran solo como referencia.",
    "Auxilio de transporte: se incluye en la base de cesantías y prima cuando el salario no supera el umbral legal; no se incluye en vacaciones ni en indemnización.",
    "Intereses sobre cesantías: se calculan solo sobre las cesantías causadas en este periodo. No se reconstruye el saldo acumulado de años anteriores ni los intereses ya pagados.",
    "Salario fijo: si el salario varió durante la relación laboral, ingresa el promedio del último año; el motor no reconstruye promedios ni retroactivos.",
    "No incluye salarios pendientes, deducciones de seguridad social, retención en la fuente, préstamos ni otros conceptos ajenos a las prestaciones.",
    "No se calculan festivos ni días hábiles: las vacaciones se valoran en dinero (15 días de salario por año completo).",
  );

  const breakdown: CalcResult["breakdown"] = [
    {
      label: "Días de servicio liquidables",
      value: diasServicio,
      format: "days",
      note: `Días calendario entre las fechas: ${diasCalendario}.`,
    },
    { label: "Salario mensual", value: salario, format: "currency" },
  ];

  if (auxilioAplicado > 0) {
    breakdown.push({
      label: "Auxilio de transporte incluido en la base",
      value: auxilioAplicado,
      format: "currency",
      note: "Aplica a cesantías y prima; no a vacaciones.",
      indent: true,
    });
  }

  breakdown.push(
    {
      label: "Cesantías",
      value: cesantias,
      format: "currency",
      note: `${formatNumber((cesantiasDias * diasServicio) / 360, 2)} días de salario.`,
    },
    {
      label: `Intereses sobre cesantías (${formatNumber(tasaIntereses, 2)} % anual)`,
      value: intereses,
      format: "currency",
      note: "Causación proporcional a los días liquidados.",
    },
    {
      label: "Prima de servicios",
      value: prima,
      format: "currency",
      note: `${formatNumber((primaDias * diasServicio) / 360, 2)} días de salario.`,
    },
    {
      label: "Vacaciones",
      value: vacaciones,
      format: "currency",
      note: `${formatNumber((vacacionesDias * diasServicio) / 360, 2)} días de salario; sin auxilio de transporte.`,
    },
  );

  if (indemnizacionAplica) {
    breakdown.push({
      label: "Indemnización por despido sin justa causa",
      value: indemnizacion,
      format: "currency",
      note:
        input.tipoContrato === "obra"
          ? "No estimada para contrato por obra o labor."
          : "Según art. 64 del CST.",
    });
  }

  breakdown.push({
    label: "Total liquidación",
    value: total,
    format: "currency",
    total: true,
  });

  const headline: CalcResult["headline"] = [
    {
      label: "Total liquidación estimada",
      value: total,
      format: "currency",
      emphasis: "primary",
    },
    { label: "Cesantías", value: cesantias, format: "currency" },
    { label: "Prima de servicios", value: prima, format: "currency" },
    { label: "Vacaciones", value: vacaciones, format: "currency" },
    { label: "Intereses sobre cesantías", value: intereses, format: "currency" },
  ];

  if (indemnizacion > 0) {
    headline.push({
      label: "Indemnización",
      value: indemnizacion,
      format: "currency",
      emphasis: "positive",
    });
  }

  return {
    headline,
    breakdown,
    chart: {
      type: "bar",
      labels: ["Cesantías", "Intereses", "Prima", "Vacaciones", "Indemnización"],
      series: [
        {
          name: "Valor",
          data: [cesantias, intereses, prima, vacaciones, indemnizacion],
        },
      ],
      valueFormat: "currency",
      caption: "Desglose de la liquidación estimada.",
    },
    notes,
    warnings,
    summary: `Liquidación por ${formatNumber(diasServicio, 0)} día(s): cesantías ${formatCop(cesantias)} · intereses ${formatCop(intereses)} · prima ${formatCop(prima)} · vacaciones ${formatCop(vacaciones)}${indemnizacion > 0 ? ` · indemnización ${formatCop(indemnizacion)}` : ""} · total ${formatCop(total)}.`,
  };
}

export const liquidacionLaboralCalculator: CalculatorDefinition<Input> = {
  slug: "liquidacion-laboral",
  category: "laboral",
  name: "Calculadora de liquidación laboral",
  shortDescription:
    "Calcula cesantías, intereses, prima, vacaciones e indemnización al terminar un contrato de trabajo.",
  intro:
    "Estima cuánto le corresponde a un trabajador al terminar su contrato en Colombia: cesantías, intereses sobre cesantías, prima de servicios, vacaciones e indemnización cuando la terminación la origina el empleador sin justa causa. La herramienta usa un año comercial de 360 días, incluye el auxilio de transporte en la base de cesantías y prima cuando corresponde, y documenta cada supuesto para que puedas revisar el resultado concepto por concepto.",
  heading: "Calculadora de liquidación laboral en Colombia",
  icon: "Briefcase",
  engineKey: "labor-settlement",
  fields: [
    {
      name: "salarioMensual",
      label: "Salario mensual",
      type: "currency",
      required: true,
      defaultValue: 2_000_000,
      placeholder: "2.000.000",
      help: "Salario base mensual sin auxilio de transporte. Si varió, usa el promedio del último año.",
    },
    {
      name: "fechaIngreso",
      label: "Fecha de ingreso",
      type: "date",
      required: true,
      help: "Primer día laborado.",
    },
    {
      name: "fechaRetiro",
      label: "Fecha de retiro",
      type: "date",
      required: true,
      help: "Último día laborado. El día de retiro no se cuenta como día de servicio.",
    },
    {
      name: "tipoContrato",
      label: "Tipo de contrato",
      type: "select",
      required: true,
      defaultValue: "indefinido",
      options: Object.entries(TIPO_LABELS).map(([value, label]) => ({ value, label })),
    },
    {
      name: "motivo",
      label: "Motivo de la terminación",
      type: "select",
      required: true,
      defaultValue: "renuncia",
      options: Object.entries(MOTIVO_LABELS).map(([value, label]) => ({ value, label })),
    },
    {
      name: "recibeAuxilioTransporte",
      label: "¿Recibe auxilio de transporte?",
      type: "select",
      required: true,
      defaultValue: "si",
      options: [
        { value: "si", label: "Sí" },
        { value: "no", label: "No" },
      ],
      help: "Solo aplica si el salario no supera el umbral legal (2 SMMLV).",
    },
    {
      name: "fechaFinContrato",
      label: "Fecha de terminación pactada",
      type: "date",
      advanced: true,
      help: "Solo para contrato a término fijo; se usa para la indemnización por salarios faltantes.",
    },
  ],
  schema: inputSchema,
  params: PARAM_REQUIREMENTS,
  calculate,
  formulas: [
    {
      title: "Días de servicio liquidables",
      expression:
        "días = meses_completos × 30 + min(días_restantes, 30)  (año comercial de 360 días)",
      explanation:
        "Se usa el año comercial de 360 días para que un año completo genere exactamente 30 días de cesantías y prima. El día de retiro no se cuenta.",
    },
    {
      title: "Cesantías",
      expression: "cesantías = (salario + auxilio) × días_cesantías × días_servicio ÷ 10.800",
      explanation:
        "Equivale a salario × días ÷ 360. El auxilio de transporte se incluye en la base cuando el salario no supera el umbral de 2 SMMLV (art. 249 CST).",
    },
    {
      title: "Intereses sobre cesantías",
      expression: "intereses = cesantías × tasa_anual ÷ 100 × días_servicio ÷ 360",
      explanation:
        "Se causan proporcionalmente al tiempo de servicio y se pagan dentro del mes de enero siguiente (art. 99 de la Ley 50 de 1990).",
    },
    {
      title: "Prima de servicios",
      expression: "prima = (salario + auxilio) × días_prima × días_servicio ÷ 10.800",
      explanation:
        "Equivale a salario × días ÷ 360. Corresponde a 30 días de salario por año, pagaderos en dos cuotas (art. 306 CST).",
    },
    {
      title: "Vacaciones",
      expression: "vacaciones = salario × días_vacaciones × días_servicio ÷ 10.800",
      explanation:
        "Equivale a salario × días ÷ 720: 15 días hábiles por año, sin incluir el auxilio de transporte (art. 186 CST).",
    },
    {
      title: "Indemnización por despido sin justa causa",
      expression:
        "contrato indefinido: 30 días por el primer año + 20 por cada año adicional (20 + 15 si el salario supera 10 SMMLV), proporcional por fracción",
      explanation:
        "Art. 64 CST (modificado por la Ley 789 de 2002, art. 28). En contrato a término fijo equivale a los salarios del tiempo faltante; en contrato por obra o labor no se estima aquí.",
    },
  ],
  examples: [
    {
      title: "Renuncia con un año completo de servicio",
      inputs: {
        salarioMensual: 2_000_000,
        fechaIngreso: "2026-01-01",
        fechaRetiro: "2026-12-31",
        tipoContrato: "indefinido",
        motivo: "renuncia",
        recibeAuxilioTransporte: "no",
      },
      result:
        "Cesantías: 2.000.000 · Intereses: 240.000 · Prima: 2.000.000 · Vacaciones: 1.000.000 · Total: 5.240.000",
      explanation:
        "Un año comercial (360 días) genera un salario de cesantías, un salario de prima, medio salario de vacaciones y 12 % de intereses sobre las cesantías.",
    },
    {
      title: "Despido sin justa causa con un año completo de servicio",
      inputs: {
        salarioMensual: 2_000_000,
        fechaIngreso: "2026-01-01",
        fechaRetiro: "2026-12-31",
        tipoContrato: "indefinido",
        motivo: "despido-sin-justa-causa",
        recibeAuxilioTransporte: "no",
      },
      result:
        "Cesantías: 2.000.000 · Intereses: 240.000 · Prima: 2.000.000 · Vacaciones: 1.000.000 · Indemnización: 2.000.000 · Total: 7.240.000",
      explanation:
        "Además de las prestaciones, el despido sin justa causa en contrato indefinido genera 30 días de salario por el primer año (art. 64 CST).",
    },
    {
      title: "Liquidación proporcional por tres meses",
      inputs: {
        salarioMensual: 2_000_000,
        fechaIngreso: "2026-01-01",
        fechaRetiro: "2026-04-01",
        tipoContrato: "indefinido",
        motivo: "renuncia",
        recibeAuxilioTransporte: "no",
      },
      result:
        "Cesantías: 500.000 · Intereses: 15.000 · Prima: 500.000 · Vacaciones: 250.000 · Total: 1.265.000",
      explanation:
        "90 días de servicio equivalen a la cuarta parte del año comercial: cesantías y prima de 0,25 salarios, vacaciones de 0,125 salarios e intereses del 3 % sobre las cesantías.",
    },
  ],
  faqs: [
    {
      question: "¿Qué conceptos incluye una liquidación laboral?",
      answer:
        "Cesantías, intereses sobre cesantías, prima de servicios y vacaciones causadas. Si el empleador termina el contrato sin justa causa, se suma la indemnización del art. 64 del CST. No incluye salarios pendientes, bonificaciones, deducciones de seguridad social ni retención en la fuente.",
    },
    {
      question: "¿El auxilio de transporte entra en la base de la liquidación?",
      answer:
        "Se incluye en la base de cesantías y de prima de servicios cuando el salario no supera el umbral legal de 2 SMMLV. No se incluye en la base de vacaciones ni en la de indemnización.",
    },
    {
      question: "¿Por qué las vacaciones equivalen a medio salario por año?",
      answer:
        "Porque la ley concede 15 días hábiles de descanso remunerado por año (art. 186 CST), que se pagan como 15 días de salario. La herramienta usa año comercial de 360 días, por lo que 15 días de salario equivalen a medio salario mensual.",
    },
    {
      question: "¿Cómo se calculan los intereses sobre cesantías?",
      answer:
        "Al 12 % anual sobre el saldo de cesantías, en proporción a los días causados. En una liquidación se calculan sobre las cesantías del periodo; si hay saldo de años anteriores, ese saldo causa intereses en enero y no se reconstruye aquí.",
    },
    {
      question: "¿Cuándo hay indemnización?",
      answer:
        "Solo cuando el empleador termina el contrato sin justa causa. En contrato indefinido se pagan 30 días por el primer año y 20 por cada año adicional (20 y 15 si el salario supera 10 SMMLV). En contrato a término fijo se pagan los salarios del tiempo faltante. La renuncia, el mutuo acuerdo y el despido con justa causa no generan indemnización.",
    },
    {
      question: "¿Sirve si el salario fue variable?",
      answer:
        "La herramienta asume un salario fijo. Si el salario varió, debes ingresar el promedio del último año de servicio; no reconstruye promedios ni pagos retroactivos.",
    },
  ],
  sources: [
    {
      label: "Código Sustantivo del Trabajo",
      normativeRef:
        "Arts. 64 (indemnización por despido sin justa causa), 186 (vacaciones), 249 (cesantías) y 306 (prima de servicios).",
    },
    {
      label: "Ley 789 de 2002",
      normativeRef:
        "Art. 28, que modifica el régimen de indemnización por despido sin justa causa del art. 64 del CST.",
    },
    {
      label: "Ley 50 de 1990",
      normativeRef:
        "Arts. 98 y 99: régimen de cesantías y pago de intereses del 12 % anual dentro del mes de enero siguiente.",
    },
    {
      label: "Decreto 1258 de 1959",
      normativeRef:
        "Reglamenta el auxilio de transporte y su tratamiento en la liquidación de prestaciones sociales.",
    },
  ],
  lastReviewedAt: "2026-12-03",
  related: [
    "cesantias",
    "intereses-de-cesantias",
    "prima-de-servicios",
    "vacaciones",
    "horas-extras",
  ],
};
