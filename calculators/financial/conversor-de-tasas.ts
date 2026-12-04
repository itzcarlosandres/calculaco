import Decimal from "decimal.js";
import { z } from "zod";

import {
  type CalcResult,
  type CalcWarning,
  type CalculatorDefinition,
} from "../types";
import {
  CAPITALIZACION_LABELS,
  MESES_POR_ANIO,
  PERIODOS_CAPITALIZACION,
  factorDesdePorcentaje,
  resultadoNoCalculable,
} from "./shared";

/**
 * Conversor de tasas de interés.
 *
 * Relaciones usadas (todas con aritmética decimal):
 * - Efectiva anual ↔ periódica: `i_per = (1 + EA)^(1/n) − 1` y
 *   `EA = (1 + i_per)^n − 1`.
 * - Nominal anual ↔ periódica: `i_per = nominal ÷ n` (la nominal solo se puede
 *   dividir entre las capitalizaciones del año).
 * - Una tasa nominal NO se convierte directamente a otra periodicidad: siempre
 *   se pasa por la efectiva anual.
 *
 * Validación: una tasa menor o igual a −100 % efectiva (o cuyo factor de
 * capitalización sea ≤ 0) no tiene raíz real y se bloquea con un mensaje claro.
 */

const tipoTasaSchema = z.enum([
  "efectiva-anual",
  "nominal-anual",
  "periodica",
]);

const inputSchema = z.object({
  tasa: z.coerce.number().finite().min(-10_000).max(10_000),
  tipoTasa: tipoTasaSchema.default("efectiva-anual"),
  periodicidad: z
    .enum(["mensual", "trimestral", "semestral", "anual"])
    .default("mensual"),
});

type Input = z.infer<typeof inputSchema>;

/** Redondea una tasa porcentual para mostrarla con 4 decimales. */
function tasaMostrada(porcentaje: number): number {
  return Number(porcentaje.toFixed(4));
}

function calculate(input: Input): CalcResult {
  const warnings: CalcWarning[] = [];
  const periodos = PERIODOS_CAPITALIZACION[input.periodicidad];
  const factor = factorDesdePorcentaje(input.tasa);

  let factorEA: Decimal;
  let factorPeriodico: Decimal;

  if (input.tipoTasa === "nominal-anual") {
    factorPeriodico = new Decimal(1).plus(factor.div(periodos));
    if (factorPeriodico.lte(0)) {
      return resultadoNoCalculable(
        "La tasa nominal ingresada es menor o igual a −100 % por periodo de capitalización: no existe una tasa efectiva equivalente. Revisa el valor.",
      );
    }
    factorEA = factorPeriodico.pow(periodos);
  } else if (input.tipoTasa === "periodica") {
    factorPeriodico = new Decimal(1).plus(factor);
    if (factorPeriodico.lte(0)) {
      return resultadoNoCalculable(
        "La tasa periódica ingresada es menor o igual a −100 %: no existe una tasa efectiva equivalente. Revisa el valor.",
      );
    }
    factorEA = factorPeriodico.pow(periodos);
  } else {
    factorEA = new Decimal(1).plus(factor);
    if (factorEA.lte(0)) {
      return resultadoNoCalculable(
        "Una tasa efectiva anual de −100 % o menos no tiene equivalente periódico real. Revisa el valor: la tasa debe ser mayor que −100 %.",
      );
    }
    factorPeriodico = factorEA.pow(new Decimal(1).div(periodos));
  }

  if (!factorEA.isFinite() || factorEA.lte(0)) {
    return resultadoNoCalculable(
      "La tasa ingresada produce una tasa efectiva anual no finita. Revisa el valor y la periodicidad.",
    );
  }

  const ea = factorEA.minus(1);
  const mensual = factorEA.pow(new Decimal(1).div(MESES_POR_ANIO)).minus(1);
  const trimestral = factorEA.pow(new Decimal(1).div(4)).minus(1);
  const semestral = factorEA.pow(new Decimal(1).div(2)).minus(1);
  const nominal = factorPeriodico.minus(1).mul(periodos);

  const eaPorcentaje = tasaMostrada(ea.mul(100).toNumber());
  const nominalPorcentaje = tasaMostrada(nominal.mul(100).toNumber());
  const periodicaPorcentaje = tasaMostrada(factorPeriodico.minus(1).mul(100).toNumber());

  if (input.tasa < 0) {
    warnings.push({
      message:
        "La tasa es negativa: los rendimientos son menores que cero. La conversión es válida matemáticamente, pero verifica si el dato es correcto.",
      severity: "warning",
    });
  } else if (input.tasa === 0) {
    warnings.push({
      message: "La tasa es 0 %: todas las equivalencias son 0 %.",
      severity: "info",
    });
  }

  if (eaPorcentaje > 100) {
    warnings.push({
      message:
        "La tasa efectiva anual equivalente supera el 100 %: revisa la unidad en la que ingresaste la tasa (¿la escribiste como porcentaje?).",
      severity: "warning",
    });
  }

  const notas = [
    "La tasa nominal anual solo puede dividirse entre su número de capitalizaciones; para cambiarla de periodicidad hay que pasar por la tasa efectiva anual.",
    "Las tasas se calculan con aritmética decimal y se muestran con hasta 4 decimales porcentuales.",
    `Equivalencia usada: i_per = (1 + EA)^(1/n) − 1 y EA = (1 + i_per)^n − 1, con n = ${periodos} para la periodicidad elegida.`,
  ];

  return {
    headline: [
      {
        label: "Tasa efectiva anual (EA)",
        value: eaPorcentaje,
        format: "percent",
        emphasis: "primary",
      },
      {
        label: "Tasa nominal anual",
        value: nominalPorcentaje,
        format: "percent",
        emphasis: "neutral",
        hint: `Con capitalización ${input.periodicidad}`,
      },
      {
        label: `Tasa periódica ${input.periodicidad}`,
        value: periodicaPorcentaje,
        format: "percent",
        emphasis: "neutral",
      },
    ],
    breakdown: [
      {
        label: "Tasa efectiva anual (EA)",
        value: eaPorcentaje,
        format: "percent",
      },
      {
        label: `Tasa nominal anual (capitalización ${input.periodicidad})`,
        value: nominalPorcentaje,
        format: "percent",
      },
      {
        label: "Tasa periódica mensual",
        value: tasaMostrada(mensual.mul(100).toNumber()),
        format: "percent",
        note: "n = 12",
      },
      {
        label: "Tasa periódica trimestral",
        value: tasaMostrada(trimestral.mul(100).toNumber()),
        format: "percent",
        note: "n = 4",
      },
      {
        label: "Tasa periódica semestral",
        value: tasaMostrada(semestral.mul(100).toNumber()),
        format: "percent",
        note: "n = 2",
      },
      {
        label: "Tasa periódica anual",
        value: tasaMostrada(ea.mul(100).toNumber()),
        format: "percent",
        note: "n = 1 (igual a la EA)",
      },
      {
        label: `Tasa periódica ${input.periodicidad}`,
        value: periodicaPorcentaje,
        format: "percent",
        total: true,
      },
    ],
    notes: notas,
    warnings,
    summary: `Tasa ${input.tasa} % (${input.tipoTasa === "efectiva-anual" ? "efectiva anual" : input.tipoTasa === "nominal-anual" ? `nominal anual con capitalización ${input.periodicidad}` : `periódica ${input.periodicidad}`}) = ${eaPorcentaje} % EA = ${nominalPorcentaje} % nominal.`,
  };
}

export const conversorDeTasasCalculator: CalculatorDefinition<Input> = {
  slug: "conversor-de-tasas",
  category: "financiera",
  name: "Conversor de tasas de interés",
  shortDescription:
    "Convierte tasas efectivas anuales, nominales y periódicas (mensual, trimestral y semestral).",
  intro:
    "Convierte cualquier tasa de interés a sus equivalentes: efectiva anual (EA), nominal anual con capitalización y tasas periódicas mensuales, trimestrales, semestrales o anuales. Es la herramienta para comparar créditos y productos de inversión que anuncian la tasa de formas distintas.",
  heading: "Conversor de tasas de interés en Colombia",
  icon: "ArrowLeftRight",
  engineKey: "rate-converter",
  fields: [
    {
      name: "tasa",
      label: "Tasa de interés",
      type: "percent",
      required: true,
      defaultValue: 12,
      min: -100,
      max: 10_000,
      step: 0.0001,
      help: "Escribe el porcentaje, por ejemplo 12 para 12 %.",
    },
    {
      name: "tipoTasa",
      label: "Tipo de tasa ingresada",
      type: "select",
      required: true,
      defaultValue: "efectiva-anual",
      options: [
        { value: "efectiva-anual", label: "Efectiva anual (EA)" },
        { value: "nominal-anual", label: "Nominal anual (con capitalización)" },
        { value: "periodica", label: "Periódica (mensual, trimestral, etc.)" },
      ],
    },
    {
      name: "periodicidad",
      label: "Periodicidad",
      type: "select",
      required: true,
      defaultValue: "mensual",
      options: Object.entries(CAPITALIZACION_LABELS).map(([value, label]) => ({
        value,
        label,
      })),
      help: "Capitalización de la tasa nominal o periodo de la tasa periódica.",
    },
  ],
  schema: inputSchema,
  params: [],
  calculate,
  formulas: [
    {
      title: "Efectiva anual a periódica",
      expression: "i_per = (1 + EA)^(1/n) − 1",
      explanation:
        "n es el número de periodos por año: 12 mensual, 4 trimestral, 2 semestral o 1 anual.",
    },
    {
      title: "Periódica a efectiva anual",
      expression: "EA = (1 + i_per)^n − 1",
      explanation:
        "Se capitaliza la tasa periódica tantas veces como periodos tenga el año.",
    },
    {
      title: "Nominal anual a periódica",
      expression: "i_per = nominal ÷ n",
      explanation:
        "La tasa nominal no incluye capitalización: se reparte entre los periodos.",
    },
    {
      title: "Nominal anual a efectiva anual",
      expression: "EA = (1 + nominal ÷ n)^n − 1",
      explanation:
        "Al capitalizar la tasa del periodo se obtiene la tasa efectiva anual equivalente.",
    },
  ],
  examples: [
    {
      title: "Convertir 12 % EA a tasa mensual",
      inputs: { tasa: 12, tipoTasa: "efectiva-anual", periodicidad: "mensual" },
      result: "Mensual: 0,9489 % · Nominal anual: 11,3866 %",
      explanation: "(1,12)^(1/12) − 1 = 0,9489 %. El nominal es 0,9489 % × 12.",
    },
    {
      title: "Convertir 12 % nominal anual (capitalización mensual) a EA",
      inputs: { tasa: 12, tipoTasa: "nominal-anual", periodicidad: "mensual" },
      result: "EA: 12,6825 % · Periódica mensual: 1 %",
      explanation: "12 % ÷ 12 = 1 % mensual; (1,01)^12 − 1 = 12,6825 % EA.",
    },
    {
      title: "Convertir 1 % mensual a efectiva anual",
      inputs: { tasa: 1, tipoTasa: "periodica", periodicidad: "mensual" },
      result: "EA: 12,6825 % · Nominal anual: 12 %",
      explanation: "(1,01)^12 − 1 = 12,6825 % EA y 1 % × 12 = 12 % nominal.",
    },
  ],
  faqs: [
    {
      question: "¿Por qué 12 % EA no es lo mismo que 12 % nominal?",
      answer:
        "Porque la efectiva ya incluye la capitalización. Un 12 % nominal con capitalización mensual equivale a 1 % mensual y a 12,6825 % efectivo anual. La EA siempre es mayor que la nominal cuando hay más de una capitalización al año.",
    },
    {
      question: "¿Puedo convertir una tasa nominal directamente a otra periodicidad?",
      answer:
        "No. Primero se convierte la nominal a su tasa periódica (nominal ÷ n), luego a efectiva anual y de allí a la periodicidad deseada. Saltarse pasos produce tasas incorrectas.",
    },
    {
      question: "¿Qué significa una tasa periódica?",
      answer:
        "Es la tasa que se aplica en cada periodo (por ejemplo, mes vencido). Multiplicarla por el número de periodos da la tasa nominal; capitalizarla da la efectiva anual.",
    },
    {
      question: "¿Qué pasa si ingreso una tasa negativa?",
      answer:
        "Se convierte igual que una positiva (por ejemplo, en época de deflación), siempre que sea mayor que −100 %. La herramienta advierte que el resultado es negativo.",
    },
    {
      question: "¿La calculadora sirve para tasas de usura?",
      answer:
        "Sirve para convertir tasas, pero no certifica si un crédito está por encima de la tasa de usura: ese límite lo publica la Superintendencia Financiera de Colombia cada mes y debe consultarse con el valor vigente.",
    },
  ],
  sources: [
    {
      label: "Matemática financiera: equivalencia de tasas de interés",
      normativeRef:
        "Fórmulas de conversión entre tasas efectivas, nominales y periódicas. No aplica normativa colombiana específica.",
    },
    {
      label: "Superintendencia Financiera de Colombia",
      normativeRef:
        "Referencia conceptual sobre tasas efectivas y nominales; la tasa de usura vigente se consulta en sus publicaciones oficiales.",
    },
  ],
  lastReviewedAt: "2026-12-03",
  related: ["prestamos", "interes-compuesto", "ahorro"],
};
