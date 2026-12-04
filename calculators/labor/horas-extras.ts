import { z } from "zod";

import { formatNumber, formatPercentValue } from "@/lib/format";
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
 * Horas extras (Colombia).
 *
 * Reglas del motor:
 * - Valor de la hora ordinaria = salario mensual ÷ divisor, con
 *   divisor = (jornada semanal ÷ 6) × 30. La jornada sale del parámetro
 *   `jornada-semanal-horas`; no se supone. La Ley 2101 de 2021 redujo la
 *   jornada máxima de 48 a 42 horas semanales de forma gradual hasta 2026, por
 *   lo que el divisor cambia con el periodo legal (48 h → 240; 42 h → 210).
 * - Cada tipo de hora extra se liquida con su propio recargo porcentual:
 *   diurna, nocturna, dominical/festiva diurna y dominical/festiva nocturna.
 *   La jornada nocturna va de 19:00 a 06:00 desde el 25 de diciembre de 2025
 *   (Ley 2466 de 2025, art. 10).
 * - El valor de la hora ordinaria se conserva con precisión completa; cada
 *   concepto se redondea HALF_UP al peso y el total suma los conceptos ya
 *   redondeados.
 *
 * Unidades de los parámetros: `jornada-semanal-horas` en horas por semana y los
 * recargos en porcentaje (25 = 25 %). La jornada ordinaria no puede superar las
 * 48 horas semanales (art. 161 CST, modificado por la Ley 2101 de 2021).
 */

const inputSchema = z.object({
  salarioMensual: z.coerce.number().finite().min(0).max(1_000_000_000_000),
  horasExtraDiurnas: z.coerce.number().finite().min(0).max(1000),
  horasExtraNocturnas: z.coerce.number().finite().min(0).max(1000),
  horasExtraDominicalesDiurnas: z.coerce.number().finite().min(0).max(1000),
  horasExtraDominicalesNocturnas: z.coerce.number().finite().min(0).max(1000),
});

type Input = z.infer<typeof inputSchema>;

const PARAM_REQUIREMENTS: ParamRequirement[] = [
  { key: "jornada-semanal-horas", label: "Jornada semanal ordinaria (horas)", required: true },
  { key: "hora-extra-diurna", label: "Recargo de hora extra diurna (%)", required: true },
  { key: "hora-extra-nocturna", label: "Recargo de hora extra nocturna (%)", required: true },
  {
    key: "hora-extra-dominical-diurna",
    label: "Recargo de hora extra dominical/festiva diurna (%)",
    required: true,
  },
  {
    key: "hora-extra-dominical-nocturna",
    label: "Recargo de hora extra dominical/festiva nocturna (%)",
    required: true,
  },
];

type Concepto = {
  label: string;
  horas: number;
  recargo: number;
  valor: number;
};

/**
 * Solo se exigen los recargos de los tipos de hora que el usuario ingresó:
 * si un tipo no se usa, su parámetro pendiente no debe bloquear el cálculo.
 */
function requerimientosRelevantes(input: Input): ParamRequirement[] {
  const requirements: ParamRequirement[] = [
    {
      key: "jornada-semanal-horas",
      label: "Jornada semanal ordinaria (horas)",
      required: true,
    },
  ];
  if (input.horasExtraDiurnas > 0) {
    requirements.push({
      key: "hora-extra-diurna",
      label: "Recargo de hora extra diurna (%)",
      required: true,
    });
  }
  if (input.horasExtraNocturnas > 0) {
    requirements.push({
      key: "hora-extra-nocturna",
      label: "Recargo de hora extra nocturna (%)",
      required: true,
    });
  }
  if (input.horasExtraDominicalesDiurnas > 0) {
    requirements.push({
      key: "hora-extra-dominical-diurna",
      label: "Recargo de hora extra dominical/festiva diurna (%)",
      required: true,
    });
  }
  if (input.horasExtraDominicalesNocturnas > 0) {
    requirements.push({
      key: "hora-extra-dominical-nocturna",
      label: "Recargo de hora extra dominical/festiva nocturna (%)",
      required: true,
    });
  }
  return requirements;
}

function calculate(input: Input, context: CalcContext): CalcResult {
  const gate = gateParameters(requerimientosRelevantes(input), context);
  if (!gate.ok) {
    return blockedResult(
      [...gate.missing, ...gate.pending],
      "Las horas extras necesitan parámetros legales verificados (jornada semanal y el recargo del tipo de hora extra solicitado).",
    );
  }

  if (input.salarioMensual <= 0) {
    return {
      headline: [],
      breakdown: [],
      notes: [],
      warnings: [
        {
          message: "El salario mensual debe ser mayor que cero para valorar las horas extras.",
          severity: "danger",
        },
      ],
    };
  }

  const jornada = context.valueOf("jornada-semanal-horas");
  const divisor = (jornada / 6) * 30;
  if (!Number.isFinite(divisor) || divisor <= 0) {
    return {
      headline: [],
      breakdown: [],
      notes: [],
      warnings: [
        {
          message:
            "La jornada semanal configurada no permite calcular un divisor válido: revisa el parámetro legal de jornada.",
          severity: "danger",
        },
      ],
    };
  }

  const notes: string[] = [];
  const warnings: CalcResult["warnings"] = [];

  if (jornada > 48) {
    warnings.push({
      message:
        "La jornada semanal configurada supera el máximo legal de 48 horas (art. 161 CST).",
      severity: "warning",
    });
  }

  const valorHora = input.salarioMensual / divisor;
  const recargoDe = (key: string, horas: number): number =>
    horas > 0 ? context.valueOf(key) : 0;
  const recargos = {
    diurna: recargoDe("hora-extra-diurna", input.horasExtraDiurnas),
    nocturna: recargoDe("hora-extra-nocturna", input.horasExtraNocturnas),
    dominicalDiurna: recargoDe(
      "hora-extra-dominical-diurna",
      input.horasExtraDominicalesDiurnas,
    ),
    dominicalNocturna: recargoDe(
      "hora-extra-dominical-nocturna",
      input.horasExtraDominicalesNocturnas,
    ),
  };

  const conceptos: Concepto[] = [
    {
      label: "Horas extra diurnas",
      horas: input.horasExtraDiurnas,
      recargo: recargos.diurna,
      valor: roundPeso(
        input.horasExtraDiurnas * valorHora * (1 + recargos.diurna / 100),
      ),
    },
    {
      label: "Horas extra nocturnas",
      horas: input.horasExtraNocturnas,
      recargo: recargos.nocturna,
      valor: roundPeso(
        input.horasExtraNocturnas * valorHora * (1 + recargos.nocturna / 100),
      ),
    },
    {
      label: "Horas extra dominicales/festivas diurnas",
      horas: input.horasExtraDominicalesDiurnas,
      recargo: recargos.dominicalDiurna,
      valor: roundPeso(
        input.horasExtraDominicalesDiurnas *
          valorHora *
          (1 + recargos.dominicalDiurna / 100),
      ),
    },
    {
      label: "Horas extra dominicales/festivas nocturnas",
      horas: input.horasExtraDominicalesNocturnas,
      recargo: recargos.dominicalNocturna,
      valor: roundPeso(
        input.horasExtraDominicalesNocturnas *
          valorHora *
          (1 + recargos.dominicalNocturna / 100),
      ),
    },
  ];

  const totalHoras = conceptos.reduce((total, concepto) => total + concepto.horas, 0);
  const total = roundPeso(
    conceptos.reduce((acumulado, concepto) => acumulado + concepto.valor, 0),
  );

  if (totalHoras === 0) {
    warnings.push({
      message: "No se ingresaron horas extras: el valor a pagar es cero.",
      severity: "info",
    });
  }

  if (totalHoras > 12) {
    warnings.push({
      message:
        "El total de horas extras supera el máximo legal de 12 horas semanales (art. 22 de la Ley 50 de 1990). Verifica la distribución de las horas.",
      severity: "warning",
    });
  }

  notes.push(
    `Divisor adoptado: (${formatNumber(jornada, 2)} horas semanales ÷ 6) × 30 = ${formatNumber(divisor, 2)} horas mensuales.`,
    "Ley 2101 de 2021: la jornada máxima se redujo de 48 a 42 horas semanales de forma gradual hasta 2026. El divisor se toma del parámetro legal vigente, no se supone.",
    "Redondeo: el valor de la hora ordinaria se conserva con precisión completa; cada concepto de hora extra se redondea HALF_UP al peso y el total suma los conceptos redondeados.",
    "Recargos: la hora extra diurna paga el recargo sobre la hora ordinaria y la nocturna suma el recargo nocturno. Las horas extra dominicales/festivas usan tasas combinadas que dependen de parámetros legales aún pendientes de verificación: mientras falten, la calculadora se bloquea si se solicitan. Los porcentajes se toman de los parámetros legales verificados.",
    "La jornada nocturna comprende de 19:00 a 06:00 desde el 25 de diciembre de 2025 (Ley 2466 de 2025, art. 10).",
    "Solo se exigen los recargos de los tipos de hora efectivamente ingresados: un parámetro pendiente de un tipo que no se usa no bloquea el cálculo.",
    "No se incluyen horas ordinarias, recargos nocturnos sin carácter de extra, dominicales no extras ni días de descanso remunerado.",
    "El máximo legal de horas extras es de 2 horas diarias y 12 semanales (art. 22 de la Ley 50 de 1990); el motor advierte si el total supera ese límite.",
  );

  return {
    headline: [
      {
        label: "Total horas extras",
        value: total,
        format: "currency",
        emphasis: "primary",
      },
      {
        label: "Valor hora ordinaria",
        value: Number(valorHora.toFixed(2)),
        format: "currency",
        hint: `${formatNumber(jornada, 2)} horas semanales ÷ 6 × 30 = ${formatNumber(divisor, 2)}.`,
      },
      {
        label: "Horas extras registradas",
        value: Number(totalHoras.toFixed(2)),
        format: "number",
      },
    ],
    breakdown: [
      { label: "Salario mensual", value: input.salarioMensual, format: "currency" },
      {
        label: "Divisor mensual",
        value: Number(divisor.toFixed(2)),
        format: "number",
        note: `(${formatNumber(jornada, 2)} ÷ 6) × 30.`,
      },
      {
        label: "Valor hora ordinaria",
        value: Number(valorHora.toFixed(2)),
        format: "currency",
      },
      ...conceptos
        .filter((concepto) => concepto.horas > 0)
        .map((concepto) => ({
          label: `${concepto.label} (${formatNumber(concepto.horas, 2)} h, ${formatPercentValue(concepto.recargo)} de recargo)`,
          value: concepto.valor,
          format: "currency" as const,
          note: `${formatNumber(concepto.horas, 2)} × ${formatCop(valorHora)} × ${formatNumber(1 + concepto.recargo / 100, 4)}.`,
        })),
      { label: "Total horas extras", value: total, format: "currency", total: true },
    ],
    notes,
    warnings,
    summary: `Horas extras: ${formatNumber(totalHoras, 2)} h · valor hora ${formatCop(valorHora)} · total ${formatCop(total)}.`,
  };
}

export const horasExtrasCalculator: CalculatorDefinition<Input> = {
  slug: "horas-extras",
  category: "laboral",
  name: "Calculadora de horas extras",
  shortDescription:
    "Calcula horas extra diurnas, nocturnas y dominicales/festivas con sus recargos legales.",
  intro:
    "Valora las horas extras de un trabajador colombiano según su salario mensual y la jornada semanal vigente. La herramienta calcula el valor de la hora ordinaria con el divisor de nómina (jornada semanal ÷ 6 × 30), aplica los recargos legales de cada tipo de hora extra y documenta el cambio de jornada de la Ley 2101 de 2021. Los porcentajes de recargo y la jornada se toman de los parámetros legales verificados, no de valores supuestos.",
  heading: "Calculadora de horas extras en Colombia",
  icon: "Clock",
  engineKey: "overtime",
  fields: [
    {
      name: "salarioMensual",
      label: "Salario mensual",
      type: "currency",
      required: true,
      defaultValue: 2_100_000,
      placeholder: "2.100.000",
      help: "Salario mensual ordinario, sin auxilio de transporte.",
    },
    {
      name: "horasExtraDiurnas",
      label: "Horas extra diurnas",
      type: "number",
      min: 0,
      max: 1000,
      defaultValue: 0,
      help: "Horas extras trabajadas entre las 6:00 a. m. y las 7:00 p. m.",
    },
    {
      name: "horasExtraNocturnas",
      label: "Horas extra nocturnas",
      type: "number",
      min: 0,
      max: 1000,
      defaultValue: 0,
      help: "Horas extras trabajadas entre las 7:00 p. m. y las 6:00 a. m.",
    },
    {
      name: "horasExtraDominicalesDiurnas",
      label: "Horas extra dominicales/festivas diurnas",
      type: "number",
      min: 0,
      max: 1000,
      defaultValue: 0,
    },
    {
      name: "horasExtraDominicalesNocturnas",
      label: "Horas extra dominicales/festivas nocturnas",
      type: "number",
      min: 0,
      max: 1000,
      defaultValue: 0,
    },
  ],
  schema: inputSchema,
  params: PARAM_REQUIREMENTS,
  calculate,
  formulas: [
    {
      title: "Divisor de nómina",
      expression: "divisor = (jornada_semanal_horas ÷ 6) × 30",
      explanation:
        "Con jornada de 48 horas el divisor es 240; con la jornada de 42 horas que completó la Ley 2101 de 2021, el divisor es 210. El valor sale del parámetro legal vigente.",
    },
    {
      title: "Valor de la hora ordinaria",
      expression: "valor_hora = salario_mensual ÷ divisor",
      explanation:
        "Es la base sobre la que se aplican los recargos de cada tipo de hora extra.",
    },
    {
      title: "Valor de cada hora extra",
      expression: "valor = horas × valor_hora × (1 + recargo ÷ 100)",
      explanation:
        "Cada tipo de hora extra tiene su propio recargo: diurna, nocturna, dominical/festiva diurna y dominical/festiva nocturna.",
    },
  ],
  examples: [
    {
      title: "Dos horas extra diurnas con salario de 2.100.000",
      inputs: {
        salarioMensual: 2_100_000,
        horasExtraDiurnas: 2,
        horasExtraNocturnas: 0,
        horasExtraDominicalesDiurnas: 0,
        horasExtraDominicalesNocturnas: 0,
      },
      result: "Total: 25.000",
      explanation:
        "Con jornada de 42 horas el divisor es 210 y la hora ordinaria vale 10.000. Dos horas extra diurnas con recargo del 25 %: 2 × 10.000 × 1,25 = 25.000.",
    },
    {
      title: "Dos horas extra diurnas y una nocturna",
      inputs: {
        salarioMensual: 2_100_000,
        horasExtraDiurnas: 2,
        horasExtraNocturnas: 1,
        horasExtraDominicalesDiurnas: 0,
        horasExtraDominicalesNocturnas: 0,
      },
      result: "Total: 42.500",
      explanation:
        "Con jornada de 42 horas la hora ordinaria vale 10.000. Diurnas: 2 × 10.000 × 1,25 = 25.000. Nocturna: 1 × 10.000 × 1,75 = 17.500. Total: 42.500.",
    },
  ],
  faqs: [
    {
      question: "¿Cómo se calcula el valor de una hora ordinaria?",
      answer:
        "Se divide el salario mensual entre el divisor de nómina, que es (jornada semanal ÷ 6) × 30. Con 48 horas semanales el divisor es 240; con 42 horas es 210.",
    },
    {
      question: "¿Qué cambió con la Ley 2101 de 2021?",
      answer:
        "La Ley 2101 de 2021 redujo la jornada máxima de trabajo de 48 a 42 horas semanales de forma gradual, con entrada en vigor completa en 2026. Al bajar la jornada, baja el divisor y sube el valor de la hora ordinaria. La calculadora toma la jornada del parámetro legal vigente, no de un valor fijo.",
    },
    {
      question: "¿Cuáles son los recargos de las horas extras?",
      answer:
        "La hora extra diurna paga el recargo del parámetro `hora-extra-diurna` (25 % con el valor verificado) y la nocturna el de `hora-extra-nocturna` (75 %). Las horas extra dominicales/festivas usan tasas combinadas que aún no están verificadas en el catálogo legal; la calculadora bloquea el cálculo si se solicitan y el parámetro está pendiente.",
    },
    {
      question: "¿Cuántas horas extras se pueden trabajar?",
      answer:
        "El máximo legal es de 2 horas diarias y 12 horas semanales (art. 22 de la Ley 50 de 1990). La calculadora advierte cuando el total de horas extras ingresadas supera las 12 horas semanales.",
    },
    {
      question: "¿Las horas extras se incluyen en la base de prestaciones?",
      answer:
        "Las horas extras y sus recargos son salario para efectos de prestaciones sociales y aportes. Esta calculadora solo valora las horas extras; para liquidar prestaciones debes incluir el promedio de horas extras en la base correspondiente.",
    },
  ],
  sources: [
    {
      label: "Código Sustantivo del Trabajo",
      normativeRef:
        "Arts. 159, 160 y 161 (jornada ordinaria), 168 num. 1 y 2 (recargo nocturno y trabajo extra, modificados por la Ley 50 de 1990, art. 24), 169 (trabajo extra) y 179 (trabajo dominical y festivo).",
    },
    {
      label: "Ley 2101 de 2021",
      normativeRef:
        "Reduce la jornada máxima de 48 a 42 horas semanales de forma gradual y modifica el art. 161 del CST.",
    },
    {
      label: "Ley 50 de 1990",
      normativeRef: "Art. 22: límite de horas extras (2 diarias y 12 semanales).",
    },
    {
      label: "Ley 2466 de 2025",
      normativeRef:
        "Art. 10: jornada nocturna de 19:00 a 06:00 (modifica el art. 160 del CST); art. 11: mantiene el máximo de 42 horas semanales.",
    },
  ],
  lastReviewedAt: "2026-12-03",
  related: [
    "recargos-nocturnos",
    "recargos-dominicales-festivos",
    "liquidacion-laboral",
    "valor-hora-laboral",
  ],
};
