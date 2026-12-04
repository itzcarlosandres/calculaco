import { z } from "zod";

import { formatCop } from "@/lib/money";

import {
  blockedResult,
  type CalcContext,
  type CalcResult,
  type CalculatorDefinition,
} from "../types";

/**
 * Retención en la fuente sobre rentas de trabajo — procedimiento 1 del
 * artículo 383 E.T.
 *
 * ESTADO: BLOQUEADA A PROPÓSITO.
 *
 * La tabla del parágrafo 2 del artículo 383 E.T. (rangos en UVT, tarifas
 * marginales e impuestos acumulados) no está verificada contra una fuente
 * oficial en este repositorio y no existe como parámetro legal cargado. Por la
 * regla del proyecto (nunca inventar valores normativos), el motor no estima
 * rangos ni porcentajes: devuelve siempre un resultado bloqueado hasta que la
 * tabla vigente se cargue como dato verificable y se valide normativamente.
 *
 * Alcance previsto: rentas de trabajo de personas naturales residentes
 * fiscales en Colombia. No cubre rentas de capital, rentas no laborales ni
 * retención de no residentes.
 */

const inputSchema = z.object({
  pagosGravables: z.coerce.number().finite().min(0).max(1_000_000_000_000),
});

type Input = z.infer<typeof inputSchema>;

const BLOQUEO_TABLA_383 =
  "La tabla de retención en la fuente del artículo 383 E.T. (parágrafo 2) no está verificada contra una fuente oficial ni cargada como parámetro legal en este repositorio. Para no inventar rangos, tarifas ni impuestos acumulados, la calculadora permanece bloqueada: se requiere validación normativa y registrar la tabla vigente como dato verificable antes de calcular.";

function calculate(input: Input, context: CalcContext): CalcResult {
  const blocked = blockedResult(["retencion-tabla-383"], BLOQUEO_TABLA_383);

  return {
    ...blocked,
    notes: [
      `Periodo de referencia: ${context.periodLabel}.`,
      `Pagos laborales gravables ingresados: ${formatCop(input.pagosGravables)}. La herramienta no los procesa mientras la tabla normativa no esté verificada.`,
      "Alcance previsto: rentas de trabajo de personas naturales residentes fiscales en Colombia, por el procedimiento 1 del artículo 383 E.T.",
      "No cubre rentas de capital, rentas no laborales, pensiones ni la retención en la fuente de no residentes.",
      "La tabla de rangos en UVT del parágrafo 2 del artículo 383 E.T. debe cargarse como parámetro legal verificado (con fuente y vigencia) antes de habilitar este motor.",
    ],
    warnings: [
      {
        message:
          "Resultado bloqueado: la herramienta no muestra ninguna cifra de retención porque la tabla normativa no está verificada.",
        severity: "danger",
      },
    ],
  };
}

export const retencionCalculator: CalculatorDefinition<Input> = {
  slug: "retencion-en-la-fuente",
  category: "tributaria",
  name: "Calculadora de retención en la fuente (rentas de trabajo)",
  shortDescription:
    "Retención en la fuente sobre pagos laborales por el procedimiento 1 del artículo 383 E.T. Actualmente bloqueada hasta verificar la tabla normativa.",
  intro:
    "Esta herramienta está destinada a estimar la retención en la fuente sobre pagos laborales de personas naturales residentes en Colombia, aplicando el procedimiento 1 del artículo 383 E.T. con la tabla del parágrafo 2 expresada en UVT. Por ahora permanece bloqueada: la tabla de rangos y tarifas no está verificada contra una fuente oficial en este repositorio y el proyecto prohíbe inventar valores normativos. Mientras el bloqueo esté activo no se muestra ninguna cifra de retención.",
  heading: "Retención en la fuente sobre rentas de trabajo",
  icon: "FileText",
  engineKey: "withholding-tax",
  fields: [
    {
      name: "pagosGravables",
      label: "Pagos laborales gravables del mes",
      type: "currency",
      required: true,
      defaultValue: 5000000,
      placeholder: "5.000.000",
      help: "Pagos gravables del mes antes de la retención. Solo aplica a rentas de trabajo de residentes; no cubre rentas de capital ni no residentes.",
    },
  ],
  schema: inputSchema,
  params: [],
  calculate,
  formulas: [
    {
      title: "Procedimiento 1 — rentas de trabajo (art. 383 E.T.)",
      expression: "retención = tabla_art_383(pagos_gravables_del_mes)",
      explanation:
        "El procedimiento 1 aplica la tabla del parágrafo 2 del artículo 383 E.T. sobre los pagos gravables del mes expresados en UVT. La tabla vigente no está cargada ni verificada, por eso el motor no ejecuta el cálculo.",
    },
    {
      title: "Expresión de los pagos en UVT",
      expression: "pagos_en_uvt = pagos_gravables ÷ valor_uvt",
      explanation:
        "La tabla normativa se expresa en UVT, de modo que la conversión usa el parámetro legal `uvt` del periodo. Sin la tabla verificada, la conversión por sí sola no permite calcular la retención.",
    },
  ],
  examples: [
    {
      title: "Escenario pendiente: pagos laborales de $5.000.000",
      inputs: { pagosGravables: 5000000 },
      result: "Cálculo bloqueado",
      explanation:
        "La herramienta no calcula la retención mientras la tabla del artículo 383 E.T. no esté verificada con fuente oficial. Este ejemplo documenta el bloqueo, no una cifra de retención.",
    },
  ],
  faqs: [
    {
      question: "¿Por qué esta calculadora está bloqueada?",
      answer:
        "Porque la tabla de retención del parágrafo 2 del artículo 383 E.T. (rangos en UVT, tarifas marginales e impuestos acumulados) no está verificada contra una fuente oficial en este repositorio. El proyecto prohíbe inventar valores normativos, así que la herramienta no estima ni muestra cifras.",
    },
    {
      question: "¿Qué es el procedimiento 1 del artículo 383 E.T.?",
      answer:
        "Es uno de los procedimientos para practicar la retención en la fuente sobre rentas de trabajo: se aplica la tabla del parágrafo 2 del artículo 383 E.T. sobre los pagos gravables del mes expresados en UVT. La tabla y sus tarifas deben tomarse del texto normativo vigente, debidamente verificado.",
    },
    {
      question: "¿Qué rentas cubriría la herramienta cuando se habilite?",
      answer:
        "Solo rentas de trabajo de personas naturales residentes fiscales en Colombia. No cubre rentas de capital, rentas no laborales, pensiones ni retención en la fuente de no residentes; esos casos tienen reglas propias.",
    },
    {
      question: "¿Qué falta para habilitar el cálculo?",
      answer:
        "Cargar la tabla del artículo 383 E.T. como parámetro legal verificado (con rangos en UVT, tarifas, impuestos acumulados, fuente, vigencia y referencia normativa) y validar el procedimiento con un revisor normativo. Hasta entonces el motor devuelve un resultado bloqueado.",
    },
    {
      question: "¿Puedo usar algún resultado de esta herramienta para declarar?",
      answer:
        "No: no se muestra ningún resultado. Cuando la tabla esté verificada, los valores seguirán siendo orientativos y deberán validarse con tu contador y con la normativa vigente al momento del pago.",
    },
  ],
  sources: [
    {
      label: "Estatuto Tributario colombiano — retención en la fuente sobre rentas de trabajo",
      normativeRef:
        "Art. 383 E.T. (procedimiento 1 y tabla del parágrafo 2, expresada en UVT).",
    },
    {
      label: "Ley 2010 de 2019 — reforma tributaria",
      normativeRef:
        "Modificaciones al esquema de retención en la fuente sobre rentas de trabajo que deben contrastarse con el texto vigente del Estatuto Tributario.",
    },
    {
      label: "Tabla del parágrafo 2 del artículo 383 E.T. — pendiente de verificación",
      normativeRef:
        "Rangos en UVT, tarifas marginales e impuestos acumulados: requieren contraste con el texto oficial antes de habilitar el cálculo.",
    },
    {
      label: "Dirección de Impuestos y Aduanas Nacionales (DIAN)",
      url: "https://www.dian.gov.co",
    },
  ],
  lastReviewedAt: "2026-12-03",
  related: ["iva", "gmf-4x1000", "uvt-a-pesos", "pesos-a-uvt"],
};
