import { z } from "zod";

import { formatPercentValue } from "@/lib/format";
import { formatCop, pctOf, roundPeso, sumMoney } from "@/lib/money";

import {
  type CalcContext,
  type CalcResult,
  type CalculatorDefinition,
  type ParamRequirement,
} from "../types";
import { blockedForParams, blockedIfMissing } from "./b-shared";

/**
 * Calculadora de aportes de trabajadores independientes (Colombia).
 *
 * Base de cotización (IBC):
 * - 40 % de los ingresos mensuales (porcentaje editable, conforme a la
 *   reglamentación de las presunciones de ingreso del art. 204 de la Ley 100 de
 *   1993);
 * - con mínimo de 1 SMMLV (Ley 100 de 1993, arts. 19 y 204);
 * - con un tope configurable en SMMLV para no estimar bases superiores al tope.
 *
 * Aportes: el independiente asume la totalidad de la cotización:
 * - salud: 12,5 % (4 % componente del afiliado + 8,5 % componente del empleador);
 * - pensión: 16 % (4 % + 12 %);
 * - ARL: tarifa según la clase de riesgo (Decreto 1295 de 1994).
 *
 * No se incluyen el Fondo de Solidaridad Pensional ni aportes voluntarios; el
 * resultado lo advierte cuando el IBC alcanza el umbral del FSP.
 */

const ARL_KEYS = ["arl-clase-1", "arl-clase-2", "arl-clase-3", "arl-clase-4", "arl-clase-5"] as const;
const CLASES_RIESGO = ["1", "2", "3", "4", "5"] as const;
const FSP_MIN_SMMLV = 4;

const PARAMS: ParamRequirement[] = [
  { key: "smmlv", label: "Salario mínimo mensual legal vigente (SMMLV)", required: true },
  { key: "salud-empleado", label: "Componente de salud del afiliado (%)", required: true },
  { key: "salud-empleador", label: "Componente de salud del empleador (%)", required: true },
  { key: "pension-empleado", label: "Componente de pensión del afiliado (%)", required: true },
  { key: "pension-empleador", label: "Componente de pensión del empleador (%)", required: true },
  ...ARL_KEYS.map((key, index) => ({
    key,
    label: `Tarifa de ARL para la clase de riesgo ${index + 1} (%)`,
    required: false,
  })),
];

const inputSchema = z.object({
  ingresoMensual: z.coerce.number().finite().min(0).max(1_000_000_000_000),
  claseRiesgo: z.enum(CLASES_RIESGO),
  porcentajeIbc: z.coerce.number().finite().min(1).max(100).default(40),
  topeIbcSmmlv: z.coerce.number().finite().min(1).max(100).default(25),
});

type Input = z.infer<typeof inputSchema>;

function arlKey(clase: (typeof CLASES_RIESGO)[number]): string {
  return `arl-clase-${clase}`;
}

function calculate(input: Input, context: CalcContext): CalcResult {
  const blocked = blockedIfMissing(context, PARAMS);
  if (blocked) return blocked;

  const smmlv = context.valueOf("smmlv");
  const saludAfiliadoPct = context.valueOf("salud-empleado");
  const saludEmpleadorPct = context.valueOf("salud-empleador");
  const pensionAfiliadoPct = context.valueOf("pension-empleado");
  const pensionEmpleadorPct = context.valueOf("pension-empleador");

  const tarifaArl = context.get(arlKey(input.claseRiesgo));
  if (tarifaArl.status !== "ok" || tarifaArl.value === null) {
    return blockedForParams(
      context,
      [arlKey(input.claseRiesgo)],
      `La tarifa de ARL para la clase de riesgo ${input.claseRiesgo} no está verificada para el periodo seleccionado.`,
    );
  }
  const arlPct = tarifaArl.value;

  const warnings: CalcResult["warnings"] = [];
  const notes: string[] = [];

  const baseCalculada = roundPeso((input.ingresoMensual * input.porcentajeIbc) / 100);
  const minimoIbc = roundPeso(smmlv);
  const topeIbc = roundPeso(smmlv * input.topeIbcSmmlv);

  let ibc = baseCalculada;
  let aplicaMinimo = false;
  let aplicaTope = false;

  if (ibc < minimoIbc) {
    ibc = minimoIbc;
    aplicaMinimo = true;
  } else if (ibc > topeIbc) {
    ibc = topeIbc;
    aplicaTope = true;
  }

  if (aplicaMinimo) {
    warnings.push({
      message: `La base calculada (${formatPercentValue(input.porcentajeIbc)} del ingreso) es inferior a 1 SMMLV; se aplicó el mínimo de ${formatCop(minimoIbc)} (Ley 100 de 1993, arts. 19 y 204).`,
      severity: "warning",
    });
  }

  if (aplicaTope) {
    warnings.push({
      message: `La base calculada supera el tope configurado de ${input.topeIbcSmmlv} SMMLV; los aportes se liquidaron sobre ${formatCop(topeIbc)}.`,
      severity: "warning",
    });
  }

  const saludAfiliado = pctOf(ibc, saludAfiliadoPct);
  const saludEmpleador = pctOf(ibc, saludEmpleadorPct);
  const saludTotal = roundPeso(sumMoney([saludAfiliado, saludEmpleador]));
  const pensionAfiliado = pctOf(ibc, pensionAfiliadoPct);
  const pensionEmpleador = pctOf(ibc, pensionEmpleadorPct);
  const pensionTotal = roundPeso(sumMoney([pensionAfiliado, pensionEmpleador]));
  const arl = pctOf(ibc, arlPct);
  const total = roundPeso(sumMoney([saludTotal, pensionTotal, arl]));

  const saludPctTotal = roundPeso(saludAfiliadoPct + saludEmpleadorPct);
  const pensionPctTotal = roundPeso(pensionAfiliadoPct + pensionEmpleadorPct);

  if (ibc >= roundPeso(smmlv * FSP_MIN_SMMLV)) {
    warnings.push({
      message:
        "Con este IBC también debes aportar al Fondo de Solidaridad Pensional (Ley 100 de 1993, art. 27). Esta calculadora no incluye ese aporte adicional ni los aportes voluntarios.",
      severity: "warning",
    });
  }

  notes.push(
    `Base de cotización: ${formatPercentValue(input.porcentajeIbc)} del ingreso mensual, con mínimo de 1 SMMLV y tope configurable. El porcentaje y el tope son editables para ajustarlos a la reglamentación vigente (Ley 100 de 1993, arts. 19 y 204).`,
  );
  notes.push(
    `El trabajador independiente asume la totalidad del aporte: salud ${formatPercentValue(saludPctTotal)} (${formatPercentValue(saludAfiliadoPct)} + ${formatPercentValue(saludEmpleadorPct)}) y pensión ${formatPercentValue(pensionPctTotal)} (${formatPercentValue(pensionAfiliadoPct)} + ${formatPercentValue(pensionEmpleadorPct)}), más la ARL de la clase de riesgo.`,
  );
  notes.push(
    "Redondeo: cada componente se calcula con aritmética decimal sobre el IBC y se redondea al peso con HALF_UP; el total es la suma de los componentes ya redondeados.",
  );
  notes.push(
    "No incluye el Fondo de Solidaridad Pensional, aportes voluntarios, riesgos laborales especiales ni cotizaciones a cajas de compensación. La periodicidad de la cotización puede variar según la estabilidad de los ingresos.",
  );

  return {
    headline: [
      {
        label: "Aporte mensual total",
        value: total,
        format: "currency",
        emphasis: "primary",
        hint: `${formatCop(saludTotal)} salud + ${formatCop(pensionTotal)} pensión + ${formatCop(arl)} ARL`,
      },
      {
        label: "Ingreso base de cotización (IBC)",
        value: ibc,
        format: "currency",
        emphasis: "neutral",
      },
      {
        label: "Salud total",
        value: saludTotal,
        format: "currency",
        emphasis: "neutral",
        hint: formatPercentValue(saludPctTotal),
      },
    ],
    breakdown: [
      { label: "Ingreso mensual", value: input.ingresoMensual, format: "currency" },
      {
        label: "Porcentaje de IBC",
        value: input.porcentajeIbc,
        format: "percent",
        note: "Editable según la reglamentación vigente",
      },
      { label: "Base calculada", value: baseCalculada, format: "currency" },
      { label: "Ingreso base de cotización (IBC)", value: ibc, format: "currency", total: true },
      {
        label: "Salud — componente del afiliado",
        value: saludAfiliado,
        format: "currency",
        indent: true,
        note: formatPercentValue(saludAfiliadoPct),
      },
      {
        label: "Salud — componente del empleador",
        value: saludEmpleador,
        format: "currency",
        indent: true,
        note: formatPercentValue(saludEmpleadorPct),
      },
      { label: "Salud total", value: saludTotal, format: "currency", total: true },
      {
        label: "Pensión — componente del afiliado",
        value: pensionAfiliado,
        format: "currency",
        indent: true,
        note: formatPercentValue(pensionAfiliadoPct),
      },
      {
        label: "Pensión — componente del empleador",
        value: pensionEmpleador,
        format: "currency",
        indent: true,
        note: formatPercentValue(pensionEmpleadorPct),
      },
      { label: "Pensión total", value: pensionTotal, format: "currency", total: true },
      {
        label: `ARL — clase de riesgo ${input.claseRiesgo}`,
        value: arl,
        format: "currency",
        indent: true,
        note: formatPercentValue(arlPct),
      },
      { label: "Total aporte mensual", value: total, format: "currency", total: true },
    ],
    notes,
    warnings,
    summary: `Ingreso ${formatCop(input.ingresoMensual)} → IBC ${formatCop(ibc)} · salud ${formatCop(saludTotal)} + pensión ${formatCop(pensionTotal)} + ARL ${formatCop(arl)} = ${formatCop(total)} al mes.`,
  };
}

export const independentContributionsCalculator: CalculatorDefinition<Input> = {
  slug: "aportes-independientes",
  category: "laboral",
  name: "Calculadora de aportes de independientes",
  shortDescription:
    "Calcula salud, pensión y ARL que debe aportar un trabajador independiente cada mes.",
  intro:
    "Calcula los aportes mensuales al Sistema de Seguridad Social de un trabajador independiente: la base de cotización (40 % del ingreso, con mínimo de 1 SMMLV), la salud total del 12,5 %, la pensión total del 16 % y la ARL según la clase de riesgo. El porcentaje de la base y el tope son editables para ajustarlos a la reglamentación vigente.",
  heading: "Aportes de trabajadores independientes en Colombia",
  icon: "UserRoundCheck",
  engineKey: "independent-contributions",
  fields: [
    {
      name: "ingresoMensual",
      label: "Ingreso mensual",
      type: "currency",
      required: true,
      defaultValue: 5000000,
      placeholder: "5.000.000",
      help: "Ingreso mensual del trabajador independiente antes de aportes.",
    },
    {
      name: "claseRiesgo",
      label: "Clase de riesgo de la ARL",
      type: "select",
      required: true,
      defaultValue: "1",
      options: [
        { value: "1", label: "Clase I — riesgo mínimo" },
        { value: "2", label: "Clase II — riesgo bajo" },
        { value: "3", label: "Clase III — riesgo medio" },
        { value: "4", label: "Clase IV — riesgo alto" },
        { value: "5", label: "Clase V — riesgo máximo" },
      ],
    },
    {
      name: "porcentajeIbc",
      label: "Porcentaje del ingreso como base de cotización",
      type: "percent",
      advanced: true,
      defaultValue: 40,
      min: 1,
      max: 100,
      step: 1,
      help: "Porcentaje del ingreso que se toma como base. Ajusta el valor si la reglamentación vigente fija otro porcentaje.",
    },
    {
      name: "topeIbcSmmlv",
      label: "Tope de cotización (SMMLV)",
      type: "number",
      advanced: true,
      defaultValue: 25,
      min: 1,
      max: 100,
      step: 1,
      help: "Límite de la base de cotización expresado en SMMLV.",
    },
  ],
  schema: inputSchema,
  params: PARAMS,
  calculate,
  formulas: [
    {
      title: "Base de cotización",
      expression:
        "IBC = mín(máx(ingreso × porcentaje IBC ÷ 100; 1 SMMLV); tope en SMMLV × SMMLV)",
      explanation:
        "El independiente cotiza sobre una presunción de ingreso; la base nunca es inferior a 1 SMMLV.",
    },
    {
      title: "Salud",
      expression: "salud = IBC × 12,5 % = IBC × (4 % + 8,5 %)",
      explanation:
        "El independiente asume los dos componentes del aporte a salud.",
    },
    {
      title: "Pensión",
      expression: "pensión = IBC × 16 % = IBC × (4 % + 12 %)",
      explanation:
        "El independiente asume los dos componentes del aporte a pensión.",
    },
    {
      title: "ARL",
      expression: "ARL = IBC × tarifa de la clase de riesgo ÷ 100",
      explanation: "La tarifa depende de la clase de riesgo asignada por la ARL.",
    },
  ],
  examples: [
    {
      title: "Ingreso de 5.000.000, clase de riesgo I",
      inputs: {
        ingresoMensual: 5000000,
        claseRiesgo: "1",
        porcentajeIbc: 40,
        topeIbcSmmlv: 25,
      },
      result: "IBC 2.000.000 · Salud 250.000 · Pensión 320.000 · ARL 10.440 · Total 580.440",
      explanation:
        "40 % de 5.000.000 = 2.000.000; salud 12,5 %, pensión 16 % y ARL 0,522 %.",
    },
    {
      title: "Ingreso de 2.000.000: aplica el mínimo de 1 SMMLV",
      inputs: {
        ingresoMensual: 2000000,
        claseRiesgo: "1",
        porcentajeIbc: 40,
        topeIbcSmmlv: 25,
      },
      result: "IBC 1.000.000 · Total 290.220",
      explanation:
        "El 40 % de 2.000.000 es 800.000, inferior a 1 SMMLV; la base se eleva al mínimo (con un SMMLV de 1.000.000 para el ejemplo).",
    },
    {
      title: "Ingreso de 5.000.000, clase de riesgo V",
      inputs: {
        ingresoMensual: 5000000,
        claseRiesgo: "5",
        porcentajeIbc: 40,
        topeIbcSmmlv: 25,
      },
      result: "ARL 139.200 · Total 709.200",
      explanation: "La clase V tiene una tarifa de ARL de 6,96 %: 2.000.000 × 6,96 % = 139.200.",
    },
  ],
  faqs: [
    {
      question: "¿Sobre qué ingreso cotiza un trabajador independiente?",
      answer:
        "Sobre una base equivalente al 40 % de sus ingresos mensuales, con un mínimo de 1 SMMLV. La base y el porcentaje son editables para ajustarlos a la reglamentación vigente.",
    },
    {
      question: "¿Cuánto paga un independiente por salud y pensión?",
      answer:
        "El independiente asume la totalidad de la cotización: 12,5 % de salud (4 % + 8,5 %) y 16 % de pensión (4 % + 12 %) sobre la base de cotización.",
    },
    {
      question: "¿También debe pagar ARL?",
      answer:
        "Sí. El trabajador independiente debe afiliarse a una ARL y cotizar según la clase de riesgo de su actividad. La tarifa se toma de los parámetros legales verificados del periodo.",
    },
    {
      question: "¿Qué pasa si el 40 % del ingreso es menor a un SMMLV?",
      answer:
        "La base de cotización se eleva al mínimo de 1 SMMLV. La calculadora lo advierte y muestra el IBC aplicado.",
    },
    {
      question: "¿Se incluye el Fondo de Solidaridad Pensional?",
      answer:
        "No. Si el IBC alcanza 4 SMMLV también corresponde un aporte adicional al FSP; esta herramienta no lo incluye y lo advierte. Tampoco incluye aportes voluntarios.",
    },
    {
      question: "¿Qué pasa si falta la tarifa de ARL de la clase elegida?",
      answer:
        "El cálculo se bloquea y se indica el parámetro faltante. La calculadora no estima tarifas de riesgos laborales.",
    },
  ],
  sources: [
    {
      label: "Ley 100 de 1993 — Base de cotización de los trabajadores independientes",
      normativeRef:
        "Art. 19: los independientes cotizan sobre los ingresos que declaren y son responsables de la totalidad de la cotización; la base no puede ser inferior al salario mínimo.",
    },
    {
      label: "Ley 100 de 1993 — Sistema General de Seguridad Social en Salud",
      normativeRef:
        "Art. 204: monto y distribución de las cotizaciones a salud; presunciones de ingreso para trabajadores independientes.",
    },
    {
      label: "Decreto 1295 de 1994",
      normativeRef:
        "Sistema General de Riesgos Profesionales (hoy Riesgos Laborales): afiliación y cotización según la clase de riesgo.",
    },
    {
      label: "Parámetros legales del periodo",
      normativeRef:
        "Claves smmlv, salud-empleado, salud-empleador, pension-empleado, pension-empleador y arl-clase-1…5 verificadas en el repositorio de parámetros legales de CalculaCO.",
    },
  ],
  lastReviewedAt: "2026-12-03",
  related: ["salario-neto", "seguridad-social", "salario-integral", "valor-hora-laboral"],
};
