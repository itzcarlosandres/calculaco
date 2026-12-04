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
 * Calculadora de aportes a seguridad social (Colombia).
 *
 * Aportes del trabajador:
 * - Salud (`salud-empleado`) y pensión (`pension-empleado`), sobre el IBC.
 *
 * Aportes del empleador:
 * - Salud (`salud-empleador`), pensión (`pension-empleador`), ARL según la clase
 *   de riesgo (`arl-clase-1` … `arl-clase-5`), caja de compensación familiar
 *   (`caja-compensacion`), SENA (`sena`) e ICBF (`icbf`).
 *
 * Exoneración del artículo 4 de la Ley 1819 de 2016: el empleador no paga salud
 * (aporte patronal), SENA ni ICBF por los trabajadores que devengan menos del
 * umbral en SMMLV (10 por defecto). El umbral es editable. La exoneración no
 * cobija el aporte del trabajador a salud, la pensión, la ARL ni la caja.
 *
 * Si la tarifa de la clase de riesgo elegida no está verificada, o falta
 * cualquier otro parámetro obligatorio, el resultado se bloquea: no se estima.
 */

const ARL_KEYS = ["arl-clase-1", "arl-clase-2", "arl-clase-3", "arl-clase-4", "arl-clase-5"] as const;
const CLASES_RIESGO = ["1", "2", "3", "4", "5"] as const;

const PARAMS: ParamRequirement[] = [
  { key: "smmlv", label: "Salario mínimo mensual legal vigente (SMMLV)", required: true },
  { key: "salud-empleado", label: "Aporte del trabajador a salud (%)", required: true },
  { key: "salud-empleador", label: "Aporte del empleador a salud (%)", required: true },
  { key: "pension-empleado", label: "Aporte del trabajador a pensión (%)", required: true },
  { key: "pension-empleador", label: "Aporte del empleador a pensión (%)", required: true },
  { key: "caja-compensacion", label: "Aporte a caja de compensación familiar (%)", required: true },
  { key: "sena", label: "Aporte al SENA (%)", required: true },
  { key: "icbf", label: "Aporte al ICBF (%)", required: true },
  ...ARL_KEYS.map((key, index) => ({
    key,
    label: `Tarifa de ARL para la clase de riesgo ${index + 1} (%)`,
    required: false,
  })),
];

const inputSchema = z.object({
  salarioBase: z.coerce.number().finite().min(0).max(1_000_000_000_000),
  claseRiesgo: z.enum(CLASES_RIESGO),
  empleadorExonerado: z.preprocess(
    (value) => value === true || value === "true" || value === 1 || value === "1",
    z.boolean(),
  ),
  umbralExoneracionSmmlv: z.coerce.number().finite().min(0).max(100).default(10),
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
  const saludEmpleado = context.valueOf("salud-empleado");
  const saludEmpleador = context.valueOf("salud-empleador");
  const pensionEmpleado = context.valueOf("pension-empleado");
  const pensionEmpleador = context.valueOf("pension-empleador");
  const cajaPct = context.valueOf("caja-compensacion");
  const senaPct = context.valueOf("sena");
  const icbfPct = context.valueOf("icbf");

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

  const topeIbc = roundPeso(smmlv * input.topeIbcSmmlv);
  const ibc = Math.min(input.salarioBase, topeIbc);
  const capped = input.salarioBase > ibc;

  const umbralPesos = roundPeso(smmlv * input.umbralExoneracionSmmlv);
  const exonerationRequested = input.empleadorExonerado;
  const exonerationAplica = exonerationRequested && input.salarioBase < umbralPesos;

  if (exonerationRequested && !exonerationAplica) {
    warnings.push({
      message: `La exoneración del art. 4 de la Ley 1819 de 2016 no aplica: el salario no es inferior a ${input.umbralExoneracionSmmlv} SMMLV (${formatCop(umbralPesos)}). Se liquidaron todos los aportes patronales.`,
      severity: "warning",
    });
  }

  if (exonerationAplica) {
    notes.push(
      "Exoneración aplicada: el empleador no paga el aporte patronal a salud (8,5 %), SENA ni ICBF para este trabajador (Ley 1819 de 2016, art. 4).",
    );
    warnings.push({
      message:
        "El interruptor de exoneración depende de la naturaleza del empleador y de la normativa vigente. La calculadora no valida si tu empleador es beneficiario; si no lo es, desactívalo.",
      severity: "info",
    });
  }

  const saludTrabajador = pctOf(ibc, saludEmpleado);
  const pensionTrabajador = pctOf(ibc, pensionEmpleado);
  const saludEmpleadorValor = exonerationAplica ? 0 : pctOf(ibc, saludEmpleador);
  const pensionEmpleadorValor = pctOf(ibc, pensionEmpleador);
  const arl = pctOf(ibc, arlPct);
  const caja = pctOf(ibc, cajaPct);
  const sena = exonerationAplica ? 0 : pctOf(ibc, senaPct);
  const icbf = exonerationAplica ? 0 : pctOf(ibc, icbfPct);

  const totalTrabajador = roundPeso(sumMoney([saludTrabajador, pensionTrabajador]));
  const totalEmpleador = roundPeso(
    sumMoney([saludEmpleadorValor, pensionEmpleadorValor, arl, caja, sena, icbf]),
  );
  const total = roundPeso(totalTrabajador + totalEmpleador);

  if (capped) {
    warnings.push({
      message: `La base de cotización se limitó al tope configurado de ${input.topeIbcSmmlv} SMMLV (${formatCop(topeIbc)}).`,
      severity: "warning",
    });
  }

  if (input.salarioBase > 0 && input.salarioBase < smmlv) {
    warnings.push({
      message:
        "El salario ingresado es inferior a 1 SMMLV. Si corresponde a una jornada parcial, verifica la base de cotización proporcional aplicable; esta herramienta calcula sobre el salario indicado.",
      severity: "warning",
    });
  }

  notes.push(
    "Los porcentajes se toman del repositorio de parámetros legales verificados para el periodo. La calculadora no supone tarifas: si falta una, bloquea el resultado.",
  );
  notes.push(
    "La exoneración del art. 4 de la Ley 1819 de 2016 solo cubre el aporte patronal a salud, SENA e ICBF. El aporte del trabajador a salud (4 %), la pensión, la ARL y la caja de compensación se siguen pagando.",
  );
  notes.push(
    "Redondeo: cada aporte se calcula con aritmética decimal sobre el IBC y se redondea al peso con HALF_UP. Los totales son la suma de los aportes ya redondeados.",
  );
  notes.push(
    "No se incluyen el Fondo de Solidaridad Pensional, aportes voluntarios, riesgos laborales especiales ni regímenes exceptuados; tampoco se valida la naturaleza del empleador frente a la exoneración.",
  );

  const arlNote = `${formatPercentValue(arlPct)} del IBC`;
  const mostrarExonerado = "Exonerado (Ley 1819 de 2016, art. 4)";

  return {
    headline: [
      {
        label: "Total aportes mensuales",
        value: total,
        format: "currency",
        emphasis: "primary",
        hint: `${formatCop(totalTrabajador)} del trabajador + ${formatCop(totalEmpleador)} del empleador`,
      },
      {
        label: "Aportes del trabajador",
        value: totalTrabajador,
        format: "currency",
        emphasis: "warning",
      },
      {
        label: "Aportes del empleador",
        value: totalEmpleador,
        format: "currency",
        emphasis: "neutral",
      },
    ],
    breakdown: [
      { label: "Salario base", value: input.salarioBase, format: "currency" },
      { label: "Base de cotización (IBC)", value: ibc, format: "currency" },
      {
        label: "Salud — trabajador",
        value: saludTrabajador,
        format: "currency",
        indent: true,
        note: `${formatPercentValue(saludEmpleado)} del IBC`,
      },
      {
        label: "Pensión — trabajador",
        value: pensionTrabajador,
        format: "currency",
        indent: true,
        note: `${formatPercentValue(pensionEmpleado)} del IBC`,
      },
      { label: "Total trabajador", value: totalTrabajador, format: "currency", total: true },
      {
        label: "Salud — empleador",
        value: saludEmpleadorValor,
        format: "currency",
        indent: true,
        note: exonerationAplica ? mostrarExonerado : `${formatPercentValue(saludEmpleador)} del IBC`,
      },
      {
        label: "Pensión — empleador",
        value: pensionEmpleadorValor,
        format: "currency",
        indent: true,
        note: `${formatPercentValue(pensionEmpleador)} del IBC`,
      },
      {
        label: `ARL — clase de riesgo ${input.claseRiesgo}`,
        value: arl,
        format: "currency",
        indent: true,
        note: arlNote,
      },
      {
        label: "Caja de compensación familiar",
        value: caja,
        format: "currency",
        indent: true,
        note: `${formatPercentValue(cajaPct)} del IBC`,
      },
      {
        label: "SENA",
        value: sena,
        format: "currency",
        indent: true,
        note: exonerationAplica ? mostrarExonerado : `${formatPercentValue(senaPct)} del IBC`,
      },
      {
        label: "ICBF",
        value: icbf,
        format: "currency",
        indent: true,
        note: exonerationAplica ? mostrarExonerado : `${formatPercentValue(icbfPct)} del IBC`,
      },
      { label: "Total empleador", value: totalEmpleador, format: "currency", total: true },
      { label: "Total aportes", value: total, format: "currency", total: true },
    ],
    notes,
    warnings,
    summary: `IBC ${formatCop(ibc)} · trabajador ${formatCop(totalTrabajador)} · empleador ${formatCop(totalEmpleador)} · total ${formatCop(total)}${exonerationAplica ? " (con exoneración del art. 4 de la Ley 1819 de 2016)" : ""}`,
  };
}

export const socialSecurityCalculator: CalculatorDefinition<Input> = {
  slug: "seguridad-social",
  category: "laboral",
  name: "Calculadora de seguridad social",
  shortDescription:
    "Calcula los aportes de salud, pensión, ARL, caja, SENA e ICBF del trabajador y del empleador.",
  intro:
    "Liquida los aportes al Sistema de Seguridad Social Integral de un trabajador dependiente: salud y pensión de ambas partes, riesgos laborales según la clase de riesgo, caja de compensación familiar, SENA e ICBF. Incluye el interruptor de la exoneración del artículo 4 de la Ley 1819 de 2016 y permite ajustar el umbral en SMMLV.",
  heading: "Aportes a seguridad social en Colombia: empleado y empleador",
  icon: "ShieldCheck",
  engineKey: "social-security",
  fields: [
    {
      name: "salarioBase",
      label: "Salario base mensual",
      type: "currency",
      required: true,
      defaultValue: 3000000,
      placeholder: "3.000.000",
      help: "Salario mensual que sirve de base para calcular los aportes.",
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
      name: "empleadorExonerado",
      label: "Aplicar exoneración del empleador (Ley 1819 de 2016)",
      type: "boolean",
      defaultValue: false,
      help: "Actívalo si el empleador está exonerado de salud, SENA e ICBF para trabajadores que devengan menos del umbral.",
    },
    {
      name: "umbralExoneracionSmmlv",
      label: "Umbral de exoneración (SMMLV)",
      type: "number",
      advanced: true,
      defaultValue: 10,
      min: 0,
      max: 100,
      step: 1,
      help: "Umbral de salario en SMMLV por debajo del cual aplica la exoneración. Es editable para reflejar el valor vigente.",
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
      expression: "IBC = mín(salario base; tope en SMMLV × SMMLV)",
      explanation:
        "Los aportes se liquidan sobre el IBC. Si el salario supera el tope configurado, se usa el tope.",
    },
    {
      title: "Aportes del trabajador",
      expression: "trabajador = IBC × (salud-empleado + pension-empleado) ÷ 100",
      explanation:
        "El trabajador aporta a salud y pensión; cada concepto se redondea al peso.",
    },
    {
      title: "Aportes del empleador",
      expression:
        "empleador = IBC × (salud-empleador + pension-empleador + ARL clase + caja + SENA + ICBF) ÷ 100",
      explanation:
        "La tarifa de ARL depende de la clase de riesgo. Si se aplica la exoneración, se excluyen salud patronal, SENA e ICBF.",
    },
    {
      title: "Exoneración del art. 4 de la Ley 1819 de 2016",
      expression:
        "exoneración aplica si empleador exonerado = sí y salario base < umbral (SMMLV)",
      explanation:
        "El umbral es editable. Si el escenario no cumple la condición, la calculadora lo advierte y liquida todos los aportes.",
    },
  ],
  examples: [
    {
      title: "Salario de 3.000.000, clase de riesgo I, sin exoneración",
      inputs: {
        salarioBase: 3000000,
        claseRiesgo: "1",
        empleadorExonerado: "false",
        umbralExoneracionSmmlv: 10,
        topeIbcSmmlv: 25,
      },
      result: "Trabajador 240.000 · Empleador 900.660 · Total 1.140.660",
      explanation:
        "Con salud 4 % + 4 %, pensión 12 %, ARL 0,522 %, caja 4 %, SENA 2 % e ICBF 3 %.",
    },
    {
      title: "Salario de 2.000.000 con exoneración activada",
      inputs: {
        salarioBase: 2000000,
        claseRiesgo: "1",
        empleadorExonerado: "true",
        umbralExoneracionSmmlv: 10,
        topeIbcSmmlv: 25,
      },
      result: "Trabajador 160.000 · Empleador 330.440 · Total 490.440",
      explanation:
        "El empleador no paga salud (8,5 %), SENA ni ICBF; sí paga pensión, ARL y caja.",
    },
    {
      title: "Salario de 3.000.000 con clase de riesgo V",
      inputs: {
        salarioBase: 3000000,
        claseRiesgo: "5",
        empleadorExonerado: "false",
        umbralExoneracionSmmlv: 10,
        topeIbcSmmlv: 25,
      },
      result: "ARL 208.800 · Empleador 1.093.800",
      explanation:
        "La clase V tiene una tarifa de ARL de 6,96 %: 3.000.000 × 6,96 % = 208.800.",
    },
  ],
  faqs: [
    {
      question: "¿Quién paga cada aporte a seguridad social?",
      answer:
        "El trabajador aporta a salud y pensión. El empleador paga su parte de salud y pensión, la ARL, la caja de compensación familiar, el SENA y el ICBF. La calculadora muestra ambos bloques por separado.",
    },
    {
      question: "¿Qué es la exoneración del artículo 4 de la Ley 1819 de 2016?",
      answer:
        "Es el beneficio por el cual el empleador no paga el aporte patronal a salud, ni SENA, ni ICBF por los trabajadores que devengan menos del umbral en SMMLV (10 por defecto). No cobija el aporte del trabajador ni la pensión, la ARL o la caja.",
    },
    {
      question: "¿La exoneración aplica siempre?",
      answer:
        "No. Depende de la naturaleza del empleador y de la normativa vigente, y solo opera por debajo del umbral de salario. La herramienta no valida si tu empleador es beneficiario; por eso el interruptor es manual y el resultado lo advierte.",
    },
    {
      question: "¿Cómo se elige la clase de riesgo?",
      answer:
        "La clase de riesgo la asigna la ARL según la actividad económica del empleador y las condiciones del puesto. La tarifa de cada clase se toma de los parámetros legales verificados del periodo.",
    },
    {
      question: "¿Qué pasa si falta la tarifa de ARL de mi clase?",
      answer:
        "El cálculo se bloquea y se indica el parámetro faltante. La calculadora nunca estima una tarifa de riesgos laborales.",
    },
    {
      question: "¿Se incluyen el FSP y los aportes voluntarios?",
      answer:
        "No. Esta herramienta calcula los aportes obligatorios listados. El Fondo de Solidaridad Pensional y los aportes voluntarios se liquidan aparte; para el descuento completo del trabajador usa la calculadora de salario neto.",
    },
  ],
  sources: [
    {
      label: "Ley 100 de 1993 — Sistema General de Seguridad Social en Salud",
      normativeRef:
        "Art. 204: monto y distribución de las cotizaciones; base de cotización y exoneración para trabajadores con salario inferior al umbral.",
    },
    {
      label: "Ley 100 de 1993 — Incapacidades y riesgos",
      normativeRef:
        "Art. 206: reconocimiento de incapacidades y financiación de los riesgos profesionales.",
    },
    {
      label: "Ley 1819 de 2016",
      normativeRef:
        "Art. 4: exoneración de aportes patronales a salud, SENA e ICBF para trabajadores que devengan menos de 10 SMMLV.",
    },
    {
      label: "Decreto 1295 de 1994",
      normativeRef:
        "Organización y administración del Sistema General de Riesgos Profesionales (hoy Riesgos Laborales).",
    },
    {
      label: "Parámetros legales del periodo",
      normativeRef:
        "Claves smmlv, salud-empleado, salud-empleador, pension-empleado, pension-empleador, caja-compensacion, sena, icbf y arl-clase-1…5 verificadas en el repositorio de parámetros legales de CalculaCO.",
    },
  ],
  lastReviewedAt: "2026-12-03",
  related: ["salario-neto", "aportes-independientes", "salario-integral", "valor-hora-laboral"],
};
