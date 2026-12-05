import { z } from "zod";

import { formatPercentValue } from "@/lib/format";
import { formatCop, pctOf, roundPeso } from "@/lib/money";

import {
  blockedResult,
  gateParameters,
  type CalcContext,
  type CalcResult,
  type CalculatorDefinition,
} from "../types";

/**
 * Aportes a salud y pensión (empleado e independiente).
 *
 * Reglas verificadas:
 * - Empleado: salud 4 % (Ley 100/1993 art. 204) y pensión 4 % (Ley 100/1993
 *   art. 206); el empleador aporta 8,5 % a salud y 12 % a pensión.
 * - Fondo de Solidaridad Pensional: 1 % adicional del IBC cuando el ingreso es
 *   igual o superior a 4 SMMLV (Ley 797/2003 art. 8).
 * - Independiente: el IBC es el 40 % del ingreso mensual, con un mínimo de
 *   1 SMMLV; cotiza salud 12,5 % y pensión 16 % sobre ese IBC.
 * - Tope de cotización: 25 SMMLV.
 *
 * No incluye ARL (riesgos laborales), caja de compensación ni parafiscales: eso
 * está en la calculadora de seguridad social.
 */

const PERFILES = ["empleado", "independiente"] as const;

const inputSchema = z.object({
  perfil: z.enum(PERFILES, {
    error: "Selecciona si el aporte es de un empleado o de un independiente",
  }),
  ingresoMensual: z.coerce
    .number({ error: "Ingresa el ingreso mensual" })
    .finite()
    .min(1, "El ingreso debe ser mayor que cero")
    .max(1_000_000_000_000),
});

type Input = z.infer<typeof inputSchema>;

const MAX_IBC_SMMLV = 25;
const FSP_UMBRAL_SMMLV = 4;
const IBC_INDEPENDIENTE = 0.4;

function calculate(input: Input, context: CalcContext): CalcResult {
  const gate = gateParameters(
    [
      { key: "smmlv", label: "Salario mínimo", required: true },
      { key: "salud-empleado", label: "Salud empleado", required: true },
      { key: "salud-empleador", label: "Salud empleador", required: true },
      { key: "pension-empleado", label: "Pensión empleado", required: true },
      { key: "pension-empleador", label: "Pensión empleador", required: true },
      { key: "fsp-empleado", label: "Fondo de solidaridad", required: false },
    ],
    context,
  );

  if (!gate.ok) {
    return blockedResult([...gate.missing, ...gate.pending]);
  }

  const smmlv = context.valueOf("smmlv");
  const saludEmpleado = context.valueOf("salud-empleado");
  const saludEmpleador = context.valueOf("salud-empleador");
  const pensionEmpleado = context.valueOf("pension-empleado");
  const pensionEmpleador = context.valueOf("pension-empleador");
  const fsp = context.require("fsp-empleado");

  const warnings: CalcResult["warnings"] = [];
  const notes: string[] = [];

  const topeIbc = smmlv * MAX_IBC_SMMLV;

  // --- Base de cotización -------------------------------------------------
  let ibc: number;
  if (input.perfil === "independiente") {
    const calculado = roundPeso(input.ingresoMensual * IBC_INDEPENDIENTE);
    ibc = Math.max(calculado, smmlv);
    if (calculado < smmlv) {
      notes.push(
        "El 40 % del ingreso es inferior a 1 SMMLV: el aporte se calcula sobre 1 SMMLV, que es el mínimo legal.",
      );
    }
  } else {
    ibc = roundPeso(input.ingresoMensual);
  }

  if (ibc > topeIbc) {
    warnings.push({
      message: `La base de cotización supera el tope de 25 SMMLV (${formatCop(topeIbc)}). El aporte se calcula sobre el tope.`,
      severity: "warning",
    });
    ibc = topeIbc;
  }

  const aplicaFsp = ibc >= smmlv * FSP_UMBRAL_SMMLV && fsp !== null && fsp > 0;

  // --- Empleado -----------------------------------------------------------
  if (input.perfil === "empleado") {
    const descuentoSalud = pctOf(ibc, saludEmpleado);
    const descuentoPension = pctOf(ibc, pensionEmpleado);
    const descuentoFsp = aplicaFsp ? pctOf(ibc, fsp as number) : 0;
    const totalEmpleado = descuentoSalud + descuentoPension + descuentoFsp;

    const aporteSaludEmpleador = pctOf(ibc, saludEmpleador);
    const aportePensionEmpleador = pctOf(ibc, pensionEmpleador);
    const totalEmpleador = aporteSaludEmpleador + aportePensionEmpleador;

    const totalSistema = totalEmpleado + totalEmpleador;
    const neto = roundPeso(input.ingresoMensual - totalEmpleado);

    if (aplicaFsp) {
      notes.push(
        `Incluye ${formatPercentValue(fsp as number)} del Fondo de Solidaridad Pensional porque el IBC es igual o superior a 4 SMMLV.`,
      );
    }

    return {
      headline: [
        {
          label: "Descuento del empleado",
          value: totalEmpleado,
          format: "currency",
          emphasis: "primary",
          hint: `Salud ${formatCop(descuentoSalud)} + pensión ${formatCop(descuentoPension)}${descuentoFsp > 0 ? ` + FSP ${formatCop(descuentoFsp)}` : ""}`,
        },
        {
          label: "Aporte del empleador",
          value: totalEmpleador,
          format: "currency",
          emphasis: "neutral",
          hint: `Salud ${formatCop(aporteSaludEmpleador)} + pensión ${formatCop(aportePensionEmpleador)}`,
        },
        {
          label: "Salario neto después de descuentos",
          value: neto,
          format: "currency",
          emphasis: "positive",
        },
      ],
      breakdown: [
        { label: "Ingreso mensual", value: input.ingresoMensual, format: "currency" },
        { label: "Base de cotización (IBC)", value: ibc, format: "currency" },
        { label: "Salud a cargo del empleado", value: descuentoSalud, format: "currency" },
        { label: "Pensión a cargo del empleado", value: descuentoPension, format: "currency" },
        ...(descuentoFsp > 0
          ? [
              {
                label: "Fondo de Solidaridad Pensional",
                value: descuentoFsp,
                format: "currency" as const,
                note: `${formatPercentValue(fsp as number)} sobre el IBC`,
              },
            ]
          : []),
        {
          label: "Total descuentos del empleado",
          value: totalEmpleado,
          format: "currency",
          total: true,
        },
        {
          label: "Salud a cargo del empleador",
          value: aporteSaludEmpleador,
          format: "currency",
          indent: true,
        },
        {
          label: "Pensión a cargo del empleador",
          value: aportePensionEmpleador,
          format: "currency",
          indent: true,
        },
        { label: "Total aportes del empleador", value: totalEmpleador, format: "currency", total: true },
        { label: "Total al sistema (empleado + empleador)", value: totalSistema, format: "currency" },
      ],
      notes: [
        ...notes,
        "No incluye ARL, caja de compensación, SENA ni ICBF: consulta la calculadora de seguridad social.",
        "El auxilio de transporte no forma parte de la base de cotización.",
      ],
      warnings,
      summary: `IBC ${formatCop(ibc)} · Descuento empleado ${formatCop(totalEmpleado)} · Aporte empleador ${formatCop(totalEmpleador)}`,
    };
  }

  // --- Independiente ------------------------------------------------------
  const saludTotal = saludEmpleado + saludEmpleador;
  const pensionTotal = pensionEmpleado + pensionEmpleador;

  const aporteSalud = pctOf(ibc, saludTotal);
  const aportePension = pctOf(ibc, pensionTotal);
  const aporteFsp = aplicaFsp ? pctOf(ibc, fsp as number) : 0;
  const totalAporte = aporteSalud + aportePension + aporteFsp;

  if (aplicaFsp) {
    notes.push(
      `Incluye ${formatPercentValue(fsp as number)} del Fondo de Solidaridad Pensional porque el IBC es igual o superior a 4 SMMLV.`,
    );
  }

  return {
    headline: [
      {
        label: "Aporte mensual a salud y pensión",
        value: totalAporte,
        format: "currency",
        emphasis: "primary",
        hint: `Salud ${formatCop(aporteSalud)} + pensión ${formatCop(aportePension)}${aporteFsp > 0 ? ` + FSP ${formatCop(aporteFsp)}` : ""}`,
      },
      {
        label: "Ingreso base de cotización",
        value: ibc,
        format: "currency",
        emphasis: "neutral",
        hint: "40 % del ingreso, con mínimo de 1 SMMLV",
      },
    ],
    breakdown: [
      { label: "Ingreso mensual como independiente", value: input.ingresoMensual, format: "currency" },
      {
        label: "IBC (40 % del ingreso)",
        value: ibc,
        format: "currency",
        note: ibc === smmlv ? "Ajustado al mínimo de 1 SMMLV" : undefined,
      },
      {
        label: `Salud (${formatPercentValue(saludTotal)})`,
        value: aporteSalud,
        format: "currency",
      },
      {
        label: `Pensión (${formatPercentValue(pensionTotal)})`,
        value: aportePension,
        format: "currency",
      },
      ...(aporteFsp > 0
        ? [
            {
              label: "Fondo de Solidaridad Pensional",
              value: aporteFsp,
              format: "currency" as const,
            },
          ]
        : []),
      { label: "Total a pagar este mes", value: totalAporte, format: "currency", total: true },
      {
        label: "Aporte anual estimado",
        value: totalAporte * 12,
        format: "currency",
        note: "12 meses con el mismo IBC",
      },
    ],
    notes: [
      ...notes,
      "Como independiente debes liquidar y pagar la planilla mensual (PILA) a través de tu operador.",
      "No incluye ARL: si tu actividad tiene riesgo, la cotización es adicional según la clase de riesgo.",
    ],
    warnings,
    summary: `IBC ${formatCop(ibc)} · Aporte mensual ${formatCop(totalAporte)} (salud ${formatCop(aporteSalud)} + pensión ${formatCop(aportePension)})`,
  };
}

export const saludYPensionCalculator: CalculatorDefinition<Input> = {
  slug: "salud-y-pension",
  category: "laboral",
  name: "Calculadora de salud y pensión",
  shortDescription:
    "Calcula los aportes a salud y pensión de un empleado o de un independiente en Colombia.",
  intro:
    "Separa y suma los aportes a salud y pensión: lo que descuenta al empleado, lo que paga el empleador y lo que debe cotizar un trabajador independiente sobre su ingreso base de cotización (IBC). Usa los porcentajes vigentes de la Ley 100 de 1993 y aplica el Fondo de Solidaridad Pensional cuando corresponde.",
  heading: "Calculadora de aportes a salud y pensión en Colombia",
  icon: "ShieldCheck",
  engineKey: "health-pension",
  fields: [
    {
      name: "perfil",
      label: "¿Quién hace el aporte?",
      type: "select",
      required: true,
      defaultValue: "empleado",
      options: [
        { value: "empleado", label: "Empleado con contrato de trabajo" },
        { value: "independiente", label: "Independiente (contratista, freelance)" },
      ],
      help: "Cambia la base de cotización y quién paga cada porcentaje.",
    },
    {
      name: "ingresoMensual",
      label: "Ingreso mensual",
      type: "currency",
      required: true,
      defaultValue: 3_000_000,
      placeholder: "3.000.000",
      help: "Para un empleado, el salario devengado. Para un independiente, el ingreso mensual estimado.",
    },
  ],
  schema: inputSchema,
  params: [
    { key: "smmlv", label: "Salario mínimo", required: true },
    { key: "salud-empleado", label: "Aporte a salud del empleado", required: true },
    { key: "salud-empleador", label: "Aporte a salud del empleador", required: true },
    { key: "pension-empleado", label: "Aporte a pensión del empleado", required: true },
    { key: "pension-empleador", label: "Aporte a pensión del empleador", required: true },
    { key: "fsp-empleado", label: "Fondo de Solidaridad Pensional", required: false },
  ],
  calculate,
  formulas: [
    {
      title: "Aporte del empleado",
      expression: "descuento = IBC × (salud + pensión + FSP)",
      explanation:
        "Sobre el ingreso base de cotización se descuenta el 4 % de salud y el 4 % de pensión; si el IBC llega a 4 SMMLV se suma el 1 % del Fondo de Solidaridad Pensional.",
    },
    {
      title: "Aporte del empleador",
      expression: "aporte = IBC × (8,5 % salud + 12 % pensión)",
      explanation:
        "El empleador paga a salud y pensión sobre la misma base de cotización del trabajador.",
    },
    {
      title: "Independientes",
      expression: "IBC = ingreso × 40 %; aporte = IBC × (12,5 % salud + 16 % pensión)",
      explanation:
        "El independiente cotiza como si fuera empleado y empleador a la vez, sobre el 40 % de su ingreso y con un mínimo de 1 SMMLV.",
    },
    {
      title: "Tope de cotización",
      expression: "IBC máximo = 25 SMMLV",
      explanation:
        "Los aportes se calculan hasta 25 salarios mínimos, sin importar que el ingreso sea mayor.",
    },
  ],
  examples: [
    {
      title: "Empleado con salario de $3.000.000",
      inputs: { perfil: "empleado", ingresoMensual: 3_000_000 },
      result: "Descuento del empleado: $240.000 · Aporte del empleador: $615.000",
      explanation:
        "4 % de salud y 4 % de pensión a cargo del empleado ($120.000 + $120.000); 8,5 % y 12 % a cargo del empleador ($255.000 + $360.000).",
    },
    {
      title: "Independiente con ingreso de $6.000.000",
      inputs: { perfil: "independiente", ingresoMensual: 6_000_000 },
      result: "IBC: $2.400.000 · Aporte mensual: $684.000",
      explanation:
        "40 % del ingreso = $2.400.000 de IBC; 12,5 % de salud ($300.000) + 16 % de pensión ($384.000).",
    },
    {
      title: "Empleado con salario alto y Fondo de Solidaridad",
      inputs: { perfil: "empleado", ingresoMensual: 10_000_000 },
      result: "El descuento incluye el 1 % del FSP",
      explanation:
        "Cuando el IBC es igual o superior a 4 SMMLV se suma el aporte al Fondo de Solidaridad Pensional.",
    },
  ],
  faqs: [
    {
      question: "¿Cuánto se descuenta por salud y pensión en Colombia?",
      answer:
        "Al empleado se le descuenta el 4 % de su ingreso base de cotización para salud y el 4 % para pensión. Si el IBC es igual o superior a 4 SMMLV se suman uno o más puntos al Fondo de Solidaridad Pensional.",
    },
    {
      question: "¿Sobre qué se calculan los aportes?",
      answer:
        "Sobre el ingreso base de cotización (IBC), que en un empleado corresponde al salario devengado (sin auxilio de transporte) y en un independiente al 40 % de sus ingresos, con un mínimo de 1 SMMLV y un máximo de 25 SMMLV.",
    },
    {
      question: "¿El independiente paga lo mismo que un empleado?",
      answer:
        "No. El independiente asume también la parte del empleador: cotiza el 12,5 % total de salud y el 16 % total de pensión sobre su IBC. Esta calculadora muestra ese aporte mensual.",
    },
    {
      question: "¿El auxilio de transporte hace parte de la base?",
      answer:
        "No. El auxilio de transporte no es salario y no se incluye en el ingreso base de cotización para salud y pensión.",
    },
    {
      question: "¿Qué pasa si gano más de 25 salarios mínimos?",
      answer:
        "Los aportes se calculan hasta el tope de 25 SMMLV. La calculadora aplica ese tope y lo advierte en el resultado.",
    },
  ],
  sources: [
    {
      label: "Ley 100 de 1993 — Sistema de Seguridad Social Integral",
      normativeRef: "Arts. 204 (salud) y 206 (pensión)",
    },
    {
      label: "Ley 797 de 2003",
      normativeRef: "Art. 8 — Fondo de Solidaridad Pensional",
    },
    {
      label: "Ley 1819 de 2016",
      normativeRef: "Art. 4 — exoneración de aportes (no aplica a pensión ni al empleado)",
    },
    {
      label: "Unidad de Pensiones y Parafiscales (UGPP)",
      url: "https://www.ugpp.gov.co/aportes",
    },
  ],
  lastReviewedAt: "2026-12-05",
  related: [
    "seguridad-social",
    "salario-neto",
    "aportes-independientes",
    "salario-integral",
  ],
};
