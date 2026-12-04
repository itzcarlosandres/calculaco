import Decimal from "decimal.js";
import { z } from "zod";

import { formatCop } from "@/lib/money";

import {
  type CalcResult,
  type CalcWarning,
  type CalculatorDefinition,
} from "../types";
import {
  DIAS_POR_ANIO,
  MESES_POR_ANIO,
  eaATasaPeriodica,
  factorDesdePorcentaje,
  pesosDesdeDecimal,
  resultadoNoCalculable,
} from "./shared";

/**
 * Interés compuesto con capitalización configurable y aportes periódicos.
 *
 * La tasa puede ser efectiva anual (EA) o nominal anual. Con la EA se obtiene
 * la tasa del periodo de capitalización con `(1 + EA)^(1/n) − 1`; con la
 * nominal se usa `nominal ÷ n`. Luego todo se lleva a una tasa mensual
 * equivalente para poder comparar aportes mensuales y anuales:
 *
 * - Capitalización diaria: n = 365 periodos por año.
 * - Capitalización mensual: n = 12.
 * - Capitalización anual: n = 1.
 *
 * Los aportes se consignan al **final** de cada mes (o de cada año) y desde ese
 * momento empiezan a generar intereses. Los saldos de la tabla anual y del
 * resultado final se redondean HALF_UP al peso.
 */

const tipoTasaSchema = z.enum(["efectiva-anual", "nominal-anual"]);
const capitalizacionSchema = z.enum(["diaria", "mensual", "anual"]);
const frecuenciaAporteSchema = z.enum(["mensual", "anual"]);

const inputSchema = z.object({
  capitalInicial: z.coerce.number().finite().min(0).max(1_000_000_000_000),
  tasa: z.coerce.number().finite().min(-1_000).max(1_000),
  tipoTasa: tipoTasaSchema.default("efectiva-anual"),
  capitalizacion: capitalizacionSchema.default("mensual"),
  anios: z.coerce.number().int().min(0).max(50).default(5),
  aporte: z.coerce.number().finite().min(0).max(1_000_000_000).default(0),
  frecuenciaAporte: frecuenciaAporteSchema.default("mensual"),
});

type Input = z.infer<typeof inputSchema>;

const PERIODOS_CAPITALIZACION: Record<Input["capitalizacion"], number> = {
  diaria: DIAS_POR_ANIO,
  mensual: MESES_POR_ANIO,
  anual: 1,
};

const CAPITALIZACION_NOMBRE: Record<Input["capitalizacion"], string> = {
  diaria: "diaria (365 veces al año)",
  mensual: "mensual (12 veces al año)",
  anual: "anual (1 vez al año)",
};

function calculate(input: Input): CalcResult {
  const warnings: CalcWarning[] = [];

  const capitalInicial = new Decimal(input.capitalInicial);
  const aporte = new Decimal(input.aporte);

  if (input.capitalInicial === 0 && input.aporte === 0) {
    return {
      headline: [
        {
          label: "Capital final",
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
            "No hay capital inicial ni aportes: el saldo final será cero. Ingresa un capital o un aporte periódico.",
          severity: "info",
        },
      ],
    };
  }

  if (input.anios === 0) {
    warnings.push({
      message:
        "El plazo es de 0 años: el capital final es igual al capital inicial y no se generan intereses.",
      severity: "info",
    });
  }

  const periodos = PERIODOS_CAPITALIZACION[input.capitalizacion];
  const tasaPeriodo =
    input.tipoTasa === "nominal-anual"
      ? factorDesdePorcentaje(input.tasa).div(periodos)
      : eaATasaPeriodica(input.tasa, periodos);

  if (!tasaPeriodo || tasaPeriodo.lte(-1)) {
    return resultadoNoCalculable(
      "La tasa ingresada no permite una capitalización válida (debe ser mayor que −100 % por periodo). Revisa el tipo de tasa y el valor.",
    );
  }

  const tasaMensual = new Decimal(1)
    .plus(tasaPeriodo)
    .pow(new Decimal(periodos).div(MESES_POR_ANIO))
    .minus(1);

  if (input.tasa < 0) {
    warnings.push({
      message:
        "La tasa es negativa: el capital pierde valor con el tiempo (deflación de rendimiento). Revisa si es lo que quieres simular.",
      severity: "warning",
    });
  } else if (input.tasa === 0) {
    warnings.push({
      message:
        "La tasa es 0 %: el saldo final será la suma del capital inicial y los aportes, sin intereses.",
      severity: "info",
    });
  }

  const meses = input.anios * MESES_POR_ANIO;
  let saldo = capitalInicial;
  let aportesAcumulados = new Decimal(0);
  const tabla: CalcResult["breakdown"] = [];

  for (let mes = 1; mes <= meses; mes += 1) {
    saldo = saldo.mul(new Decimal(1).plus(tasaMensual));

    const hayAporte =
      aporte.gt(0) &&
      (input.frecuenciaAporte === "mensual" || mes % MESES_POR_ANIO === 0);

    if (hayAporte) {
      saldo = saldo.plus(aporte);
      aportesAcumulados = aportesAcumulados.plus(aporte);
    }

    if (mes % MESES_POR_ANIO === 0) {
      const anio = mes / MESES_POR_ANIO;
      const saldoRedondeado = pesosDesdeDecimal(saldo);
      tabla.push({
        label: `Año ${anio}`,
        value: saldoRedondeado,
        format: "currency",
        note: `Aportes acumulados ${formatCop(pesosDesdeDecimal(aportesAcumulados))} · Intereses ${formatCop(saldoRedondeado - input.capitalInicial - pesosDesdeDecimal(aportesAcumulados))}`,
      });
    }
  }

  const capitalFinal = pesosDesdeDecimal(saldo);
  const totalAportado =
    pesosDesdeDecimal(capitalInicial) + pesosDesdeDecimal(aportesAcumulados);
  const intereses = capitalFinal - totalAportado;
  const tasaEAEquivalente = new Decimal(1).plus(tasaMensual).pow(MESES_POR_ANIO).minus(1);

  const notas = [
    "Los intereses se capitalizan según la frecuencia elegida y los aportes se consignan al final de cada mes o año.",
    "Los saldos se redondean HALF_UP al peso en el resultado y en la tabla; por eso la suma de intereses y aportes puede diferir en un peso.",
    `Tasa efectiva anual equivalente: ${(tasaEAEquivalente.toNumber() * 100).toFixed(4)} %.`,
  ];

  if (input.tipoTasa === "nominal-anual") {
    notas.push(
      "La tasa nominal anual se reparte entre los periodos de capitalización antes de calcular los intereses.",
    );
  }

  let chart: CalcResult["chart"];
  if (tabla.length > 0) {
    const filas = tabla.map((fila) => Number(fila.value));
    const series: NonNullable<CalcResult["chart"]>["series"] = [
      { name: "Saldo", data: filas },
    ];
    if (input.aporte > 0) {
      series.push({
        name: "Aportes acumulados",
        data: tabla.map((_, indice) =>
          pesosDesdeDecimal(
            capitalInicial.plus(
              aporte.mul(
                input.frecuenciaAporte === "mensual"
                  ? (indice + 1) * MESES_POR_ANIO
                  : indice + 1,
              ),
            ),
          ),
        ),
      });
    }
    chart = {
      type: "line",
      labels: tabla.map((fila) => String(fila.label)),
      series,
      valueFormat: "currency",
      caption: "Evolución del saldo al cierre de cada año.",
    };
  }

  return {
    headline: [
      {
        label: "Capital final",
        value: capitalFinal,
        format: "currency",
        emphasis: "primary",
      },
      {
        label: "Intereses generados",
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
      { label: "Capital inicial", value: input.capitalInicial, format: "currency" },
      {
        label: "Aporte periódico",
        value: input.aporte,
        format: "currency",
        note:
          input.frecuenciaAporte === "mensual" ? "Cada mes" : "Cada año",
      },
      {
        label: "Capitalización",
        value: CAPITALIZACION_NOMBRE[input.capitalizacion],
        format: "text",
      },
      {
        label: "Tasa efectiva anual equivalente",
        value: Number((tasaEAEquivalente.toNumber() * 100).toFixed(4)),
        format: "percent",
      },
      { label: "Total aportado", value: totalAportado, format: "currency" },
      { label: "Intereses", value: intereses, format: "currency" },
      ...tabla,
      {
        label: "Capital final",
        value: capitalFinal,
        format: "currency",
        total: true,
      },
    ],
    chart,
    notes: notas,
    warnings,
    summary: `Con ${formatCop(input.capitalInicial)} iniciales, ${input.aporte > 0 ? `${formatCop(input.aporte)} ${input.frecuenciaAporte === "mensual" ? "mensuales" : "anuales"} ` : ""}al ${input.tasa} % durante ${input.anios} años: capital final ${formatCop(capitalFinal)} e intereses ${formatCop(intereses)}.`,
  };
}

export const interesCompuestoCalculator: CalculatorDefinition<Input> = {
  slug: "interes-compuesto",
  category: "financiera",
  name: "Calculadora de interés compuesto",
  shortDescription:
    "Proyecta tu capital con interés compuesto y aportes periódicos.",
  intro:
    "Calcula cuánto crecerá tu dinero con interés compuesto. Elige la capitalización (diaria, mensual o anual), agrega aportes periódicos opcionales y revisa la evolución año a año del saldo y de los intereses generados.",
  heading: "Calculadora de interés compuesto",
  icon: "TrendingUp",
  engineKey: "compound-interest",
  fields: [
    {
      name: "capitalInicial",
      label: "Capital inicial",
      type: "currency",
      required: true,
      defaultValue: 1000000,
      placeholder: "1.000.000",
      help: "Monto con el que empiezas.",
    },
    {
      name: "tasa",
      label: "Tasa de interés",
      type: "percent",
      required: true,
      defaultValue: 12,
      min: -1000,
      max: 1000,
      step: 0.01,
      help: "Tasa efectiva anual o nominal anual según el tipo elegido.",
    },
    {
      name: "tipoTasa",
      label: "Tipo de tasa",
      type: "select",
      required: true,
      defaultValue: "efectiva-anual",
      options: [
        { value: "efectiva-anual", label: "Efectiva anual (EA)" },
        { value: "nominal-anual", label: "Nominal anual" },
      ],
    },
    {
      name: "capitalizacion",
      label: "Capitalización",
      type: "select",
      required: true,
      defaultValue: "mensual",
      options: [
        { value: "diaria", label: "Diaria" },
        { value: "mensual", label: "Mensual" },
        { value: "anual", label: "Anual" },
      ],
    },
    {
      name: "anios",
      label: "Plazo en años",
      type: "integer",
      required: true,
      defaultValue: 5,
      min: 0,
      max: 50,
      step: 1,
    },
    {
      name: "aporte",
      label: "Aporte periódico",
      type: "currency",
      advanced: true,
      defaultValue: 0,
      min: 0,
      help: "Opcional. Se consigna al final de cada mes o de cada año.",
    },
    {
      name: "frecuenciaAporte",
      label: "Frecuencia del aporte",
      type: "select",
      advanced: true,
      defaultValue: "mensual",
      options: [
        { value: "mensual", label: "Mensual" },
        { value: "anual", label: "Anual" },
      ],
    },
  ],
  schema: inputSchema,
  params: [],
  calculate,
  formulas: [
    {
      title: "Capital final con capitalización",
      expression: "F = C × (1 + i_per)^(n × t)",
      explanation:
        "i_per es la tasa del periodo de capitalización y t el plazo en años. Con aportes se suma el valor futuro de la anualidad.",
    },
    {
      title: "Tasa periódica desde la efectiva anual",
      expression: "i_per = (1 + EA)^(1/n) − 1",
      explanation:
        "n es el número de capitalizaciones por año: 365 (diaria), 12 (mensual) o 1 (anual).",
    },
    {
      title: "Tasa periódica desde la nominal anual",
      expression: "i_per = nominal ÷ n",
      explanation:
        "La tasa nominal solo se puede dividir entre el número de periodos de capitalización.",
    },
    {
      title: "Valor futuro de los aportes",
      expression: "VF = A × ((1 + i)^m − 1) ÷ i",
      explanation:
        "A es el aporte, i la tasa mensual equivalente y m el número de aportes. Con i = 0, VF = A × m.",
    },
  ],
  examples: [
    {
      title: "1.000.000 al 12 % EA durante 1 año con capitalización mensual",
      inputs: {
        capitalInicial: 1000000,
        tasa: 12,
        tipoTasa: "efectiva-anual",
        capitalizacion: "mensual",
        anios: 1,
      },
      result: "Capital final: $1.120.000 · Intereses: $120.000",
      explanation:
        "Una tasa efectiva anual del 12 % produce exactamente 1.120.000 en un año, sin importar la capitalización elegida.",
    },
    {
      title: "1.000.000 al 12 % nominal anual con capitalización mensual",
      inputs: {
        capitalInicial: 1000000,
        tasa: 12,
        tipoTasa: "nominal-anual",
        capitalizacion: "mensual",
        anios: 1,
      },
      result: "Capital final: $1.126.825 · Intereses: $126.825",
      explanation:
        "La tasa del periodo es 12 % ÷ 12 = 1 % mensual: 1.000.000 × 1,01^12 = 1.126.825,03.",
    },
    {
      title: "1.000.000 inicial y 100.000 mensuales al 12 % nominal anual (1 % mensual) durante 1 año",
      inputs: {
        capitalInicial: 1000000,
        tasa: 12,
        tipoTasa: "nominal-anual",
        capitalizacion: "mensual",
        anios: 1,
        aporte: 100000,
        frecuenciaAporte: "mensual",
      },
      result: "Capital final: $2.395.075 · Aportado: $2.200.000",
      explanation:
        "Los aportes se consignan al final de cada mes; el primero gana 11 meses de interés.",
    },
  ],
  faqs: [
    {
      question: "¿Qué diferencia hay entre tasa efectiva anual y nominal anual?",
      answer:
        "La efectiva anual ya incluye el efecto de la capitalización. La nominal anual se reparte entre los periodos (por ejemplo, 12 % nominal con capitalización mensual equivale a 1 % mensual) y produce una tasa efectiva mayor.",
    },
    {
      question: "¿Cuándo se consignan los aportes?",
      answer:
        "Al final de cada mes o de cada año, según la frecuencia elegida. Por eso el primer aporte gana menos intereses que si se hiciera al inicio del periodo.",
    },
    {
      question: "¿Puedo usar una tasa negativa?",
      answer:
        "Sí, si la tasa es mayor que −100 % por periodo. En ese caso el capital pierde valor y la herramienta te lo advierte; una tasa de −100 % o menos no es convertible.",
    },
    {
      question: "¿Qué es la capitalización diaria?",
      answer:
        "Significa que los intereses se suman al capital cada día (365 periodos al año). Con una tasa nominal produce más intereses que la capitalización mensual, porque capitaliza más veces.",
    },
    {
      question: "¿La tabla muestra valores exactos?",
      answer:
        "Los saldos se calculan con aritmética decimal y se redondean HALF_UP al peso en cada fila visible. La suma de intereses y aportes puede diferir en un peso por ese redondeo.",
    },
  ],
  sources: [
    {
      label: "Matemática financiera: interés compuesto y anualidades",
      normativeRef:
        "Fórmulas de capitalización compuesta y valor futuro de anualidades. No aplica normativa colombiana específica.",
    },
    {
      label: "Superintendencia Financiera de Colombia",
      normativeRef:
        "Referencia conceptual sobre tasas efectivas, nominales y capitalización.",
    },
  ],
  lastReviewedAt: "2026-12-03",
  related: ["ahorro", "interes-simple", "rentabilidad", "inflacion"],
};
