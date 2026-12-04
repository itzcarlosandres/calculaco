import Decimal from "decimal.js";
import { z } from "zod";

import { formatCop } from "@/lib/money";

import {
  type CalcResult,
  type CalcWarning,
  type CalculatorDefinition,
} from "../types";
import { pesosDesdeDecimal, resultadoNoCalculable } from "./shared";

/**
 * Inflación: valor nominal equivalente y pérdida de poder adquisitivo.
 *
 * Con una inflación anual `i` y un plazo de `n` años:
 * - Factor acumulado: `(1 + i)^n`.
 * - Valor nominal equivalente (lo que costará la misma canasta): `V × factor`.
 * - Poder de compra de hoy dentro de n años: `V ÷ factor`.
 * - Pérdida de poder adquisitivo: `V − V ÷ factor`.
 *
 * Una inflación negativa (deflación) es válida: en ese caso el poder de compra
 * aumenta. Una inflación de −100 % o menos no permite calcular equivalencias.
 */

const inputSchema = z.object({
  valorActual: z.coerce.number().finite().min(0).max(1_000_000_000_000),
  inflacionAnual: z.coerce.number().finite().min(-100).max(1_000).default(5),
  anios: z.coerce.number().int().min(0).max(50).default(3),
});

type Input = z.infer<typeof inputSchema>;

function calculate(input: Input): CalcResult {
  const warnings: CalcWarning[] = [];

  if (input.valorActual === 0) {
    return {
      headline: [
        {
          label: "Valor nominal equivalente",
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
            "El valor actual es cero: no hay poder de compra que proyectar. Ingresa un valor mayor que cero.",
          severity: "info",
        },
      ],
    };
  }

  const factor = new Decimal(1).plus(new Decimal(input.inflacionAnual).div(100));
  if (factor.lte(0)) {
    return resultadoNoCalculable(
      "Una inflación de −100 % o menos no permite calcular valores equivalentes: el factor acumulado sería cero o negativo.",
    );
  }

  if (input.anios === 0) {
    warnings.push({
      message:
        "El plazo es de 0 años: el valor nominal y el poder de compra no cambian.",
      severity: "info",
    });
  }
  if (input.inflacionAnual === 0) {
    warnings.push({
      message:
        "La inflación es 0 %: el valor nominal equivalente y el poder de compra se mantienen iguales.",
      severity: "info",
    });
  } else if (input.inflacionAnual < 0) {
    warnings.push({
      message:
        "La inflación es negativa (deflación): el poder adquisitivo aumenta y el valor nominal equivalente baja.",
      severity: "info",
    });
  }

  const factorAcumulado = factor.pow(input.anios);
  const valorNominalExacto = new Decimal(input.valorActual).mul(factorAcumulado);
  const poderAdquisitivoExacto = new Decimal(input.valorActual).div(factorAcumulado);

  const valorNominal = pesosDesdeDecimal(valorNominalExacto);
  const poderAdquisitivo = pesosDesdeDecimal(poderAdquisitivoExacto);
  const perdida = input.valorActual - poderAdquisitivo;
  const inflacionAcumuladaPct = Number(
    (factorAcumulado.minus(1).toNumber() * 100).toFixed(4),
  );

  const etiquetaPerdida = perdida >= 0 ? "Pérdida de poder adquisitivo" : "Ganancia de poder adquisitivo";

  const notas = [
    "El valor nominal equivalente es lo que costaría hoy la misma canasta de bienes después de los años indicados, si la inflación se mantiene constante.",
    "El poder adquisitivo indica cuánto valdría hoy el dinero dentro de n años: con inflación positiva, compra menos que ahora.",
    "La inflación se aplica de forma compuesta; una inflación anual constante del 5 % no equivale a sumar 5 % por cada año.",
  ];

  const labels: string[] = ["Hoy"];
  const serieNominal: number[] = [pesosDesdeDecimal(new Decimal(input.valorActual))];
  const seriePoder: number[] = [pesosDesdeDecimal(new Decimal(input.valorActual))];

  for (let anio = 1; anio <= input.anios; anio += 1) {
    const factorAnio = factor.pow(anio);
    labels.push(`Año ${anio}`);
    serieNominal.push(
      pesosDesdeDecimal(new Decimal(input.valorActual).mul(factorAnio)),
    );
    seriePoder.push(
      pesosDesdeDecimal(new Decimal(input.valorActual).div(factorAnio)),
    );
  }

  const chart: CalcResult["chart"] = {
    type: "line",
    labels,
    series: [
      { name: "Valor nominal equivalente", data: serieNominal },
      { name: "Poder de compra de hoy", data: seriePoder },
    ],
    valueFormat: "currency",
    caption:
      "Cómo cambian el valor nominal necesario y el poder de compra del dinero con la inflación.",
  };

  return {
    headline: [
      {
        label: "Valor nominal equivalente",
        value: valorNominal,
        format: "currency",
        emphasis: "primary",
        hint: `Dentro de ${input.anios} ${input.anios === 1 ? "año" : "años"}`,
      },
      {
        label: etiquetaPerdida,
        value: Math.abs(perdida),
        format: "currency",
        emphasis: perdida > 0 ? "warning" : "positive",
      },
      {
        label: "Inflación acumulada",
        value: inflacionAcumuladaPct,
        format: "percent",
        emphasis: "neutral",
      },
    ],
    breakdown: [
      { label: "Valor actual", value: input.valorActual, format: "currency" },
      {
        label: "Inflación anual",
        value: input.inflacionAnual,
        format: "percent",
      },
      {
        label: "Plazo",
        value: input.anios,
        format: "number",
        note: `${input.anios} ${input.anios === 1 ? "año" : "años"}`,
      },
      {
        label: "Factor acumulado",
        value: Number(factorAcumulado.toDecimalPlaces(6, Decimal.ROUND_HALF_UP).toNumber()),
        format: "number",
      },
      {
        label: "Inflación acumulada",
        value: inflacionAcumuladaPct,
        format: "percent",
      },
      {
        label: "Valor nominal equivalente",
        value: valorNominal,
        format: "currency",
      },
      {
        label: "Poder de compra de hoy",
        value: poderAdquisitivo,
        format: "currency",
      },
      {
        label: etiquetaPerdida,
        value: Math.abs(perdida),
        format: "currency",
        total: true,
      },
    ],
    chart,
    notes: notas,
    warnings,
    summary: `Con una inflación anual de ${input.inflacionAnual} % durante ${input.anios} años, ${formatCop(input.valorActual)} hoy equivalen a ${formatCop(valorNominal)} nominales y conservan un poder de compra de ${formatCop(poderAdquisitivo)} (${etiquetaPerdida.toLowerCase()}: ${formatCop(Math.abs(perdida))}).`,
  };
}

export const inflacionCalculator: CalculatorDefinition<Input> = {
  slug: "inflacion",
  category: "financiera",
  name: "Calculadora de inflación",
  shortDescription:
    "Calcula el valor nominal equivalente y la pérdida de poder adquisitivo por inflación.",
  intro:
    "Descubre cuánto poder de compra pierde tu dinero con la inflación. Ingresa un valor actual, la inflación anual esperada y el número de años: la calculadora muestra el valor nominal equivalente (lo que costará la misma canasta) y cuánto valdrá hoy ese dinero en el futuro.",
  heading: "Calculadora de inflación y poder adquisitivo",
  icon: "TrendingDown",
  engineKey: "inflation",
  fields: [
    {
      name: "valorActual",
      label: "Valor actual",
      type: "currency",
      required: true,
      defaultValue: 1000000,
      placeholder: "1.000.000",
      help: "Monto de hoy sobre el que quieres medir la inflación.",
    },
    {
      name: "inflacionAnual",
      label: "Inflación anual",
      type: "percent",
      required: true,
      defaultValue: 5,
      min: -100,
      max: 1000,
      step: 0.01,
      help: "Variación anual esperada de los precios. Puede ser negativa (deflación).",
    },
    {
      name: "anios",
      label: "Plazo en años",
      type: "integer",
      required: true,
      defaultValue: 3,
      min: 0,
      max: 50,
      step: 1,
    },
  ],
  schema: inputSchema,
  params: [],
  calculate,
  formulas: [
    {
      title: "Factor acumulado de inflación",
      expression: "factor = (1 + inflación ÷ 100)^años",
      explanation:
        "La inflación es compuesta: se multiplica año tras año, no se suma.",
    },
    {
      title: "Valor nominal equivalente",
      expression: "valor_nominal = valor_actual × factor",
      explanation:
        "Es lo que costará la misma canasta de bienes dentro del plazo indicado.",
    },
    {
      title: "Poder de compra de hoy",
      expression: "poder = valor_actual ÷ factor",
      explanation:
        "Es el valor real, en pesos de hoy, que tendrá ese dinero dentro del plazo.",
    },
    {
      title: "Pérdida de poder adquisitivo",
      expression: "pérdida = valor_actual − poder",
      explanation:
        "Su porcentaje es 1 − 1 ÷ factor. Con deflación, el resultado es una ganancia.",
    },
  ],
  examples: [
    {
      title: "1.000.000 con 5 % de inflación anual durante 3 años",
      inputs: { valorActual: 1000000, inflacionAnual: 5, anios: 3 },
      result:
        "Nominal: $1.157.625 · Poder de compra: $863.838 · Pérdida: $136.162",
      explanation:
        "1,05^3 = 1,157625; 1.000.000 × 1,157625 = 1.157.625 y la pérdida es 13,6162 %.",
    },
    {
      title: "1.000.000 con 10 % de inflación anual durante 2 años",
      inputs: { valorActual: 1000000, inflacionAnual: 10, anios: 2 },
      result: "Nominal: $1.210.000 · Poder de compra: $826.446 · Pérdida: $173.554",
      explanation: "1,10^2 = 1,21; 1.000.000 ÷ 1,21 = 826.446,28.",
    },
    {
      title: "1.000.000 con 0 % de inflación durante 5 años",
      inputs: { valorActual: 1000000, inflacionAnual: 0, anios: 5 },
      result: "Nominal: $1.000.000 · Pérdida: $0",
      explanation: "Sin inflación el poder adquisitivo no cambia.",
    },
  ],
  faqs: [
    {
      question: "¿Qué significa valor nominal equivalente?",
      answer:
        "Es el monto de dinero que necesitarías dentro de n años para comprar lo mismo que hoy compras con el valor actual, si la inflación se mantiene. Por ejemplo, con 5 % anual, en 3 años necesitas 1,157625 veces más pesos.",
    },
    {
      question: "¿Por qué la pérdida no es simplemente inflación × años?",
      answer:
        "Porque la inflación es compuesta: cada año se aplica sobre los precios ya inflados. Con 5 % anual, tres años equivalen a 15,7625 % acumulado, no a 15 %.",
    },
    {
      question: "¿Puedo usar una inflación negativa?",
      answer:
        "Sí. Una inflación negativa (deflación) aumenta el poder adquisitivo del dinero. La calculadora muestra una ganancia en lugar de una pérdida.",
    },
    {
      question: "¿De dónde sale la inflación que debo usar?",
      answer:
        "Puedes usar la inflación anual observada del DANE, la meta del Banco de la República o un supuesto propio. Esta calculadora no fija la inflación: la ingresas tú y la herramienta no sustituye las cifras oficiales.",
    },
    {
      question: "¿Sirve para ajustar un salario o una deuda?",
      answer:
        "Sí, como referencia para estimar el efecto de la inflación. Los ajustes salariales y las obligaciones pueden tener reglas propias (por ejemplo, el salario mínimo se fija por decreto), que debes consultar aparte.",
    },
  ],
  sources: [
    {
      label: "Matemática financiera: inflación y poder adquisitivo",
      normativeRef:
        "Fórmulas de valor nominal y valor real con inflación compuesta. No aplica normativa colombiana específica.",
    },
    {
      label: "Banco de la República de Colombia",
      normativeRef:
        "Referencia conceptual sobre inflación y política monetaria; las cifras oficiales de inflación las publica el DANE.",
    },
  ],
  lastReviewedAt: "2026-12-03",
  related: ["rentabilidad", "interes-compuesto", "descuentos"],
};
