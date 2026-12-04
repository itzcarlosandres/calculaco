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
 * Calculadora de salario neto (Colombia).
 *
 * Deducciones legales del trabajador dependiente:
 * - Salud: porcentaje `salud-empleado` del IBC (Ley 100 de 1993, art. 204).
 * - Pensión: porcentaje `pension-empleado` del IBC (Sistema General de Pensiones).
 * - Fondo de Solidaridad Pensional (FSP): aporte adicional del `fsp-empleado`
 *   únicamente cuando la base de cotización es igual o superior a 4 SMMLV
 *   (Ley 100 de 1993, art. 27).
 * - Retención en la fuente y otras deducciones: las ingresa el usuario; la
 *   calculadora no las determina ni las estima.
 *
 * Ningún porcentaje ni el SMMLV se escriben en el motor: se leen del snapshot de
 * parámetros legales y, si faltan, el cálculo se bloquea.
 */

const FSP_MIN_SMMLV = 4;
const FSP_ESCALA_MAX_SMMLV = 16;

const PARAMS: ParamRequirement[] = [
  { key: "smmlv", label: "Salario mínimo mensual legal vigente (SMMLV)", required: true },
  { key: "salud-empleado", label: "Aporte del trabajador a salud (% del IBC)", required: true },
  { key: "pension-empleado", label: "Aporte del trabajador a pensión (% del IBC)", required: true },
  {
    key: "fsp-empleado",
    label: "Aporte adicional al Fondo de Solidaridad Pensional (% del IBC)",
    required: false,
  },
];

const inputSchema = z.object({
  salarioBruto: z.coerce.number().finite().min(0).max(1_000_000_000_000),
  otrasDeducciones: z.coerce.number().finite().min(0).max(1_000_000_000_000).default(0),
  retencionFuente: z.coerce.number().finite().min(0).max(1_000_000_000_000).default(0),
  topeIbcSmmlv: z.coerce.number().finite().min(1).max(100).default(25),
});

type Input = z.infer<typeof inputSchema>;

function calculate(input: Input, context: CalcContext): CalcResult {
  const blocked = blockedIfMissing(context, PARAMS);
  if (blocked) return blocked;

  const smmlv = context.valueOf("smmlv");
  const saludPct = context.valueOf("salud-empleado");
  const pensionPct = context.valueOf("pension-empleado");

  const notes: string[] = [];
  const warnings: CalcResult["warnings"] = [];

  const topeIbc = roundPeso(smmlv * input.topeIbcSmmlv);
  const ibc = Math.min(input.salarioBruto, topeIbc);
  const capped = input.salarioBruto > ibc;

  const salud = pctOf(ibc, saludPct);
  const pension = pctOf(ibc, pensionPct);

  const fspThreshold = roundPeso(smmlv * FSP_MIN_SMMLV);
  let fsp = 0;

  if (ibc >= fspThreshold) {
    const fspParam = context.get("fsp-empleado");
    if (fspParam.status !== "ok" || fspParam.value === null) {
      return blockedForParams(
        context,
        ["fsp-empleado"],
        "Tu base de cotización alcanza el umbral del Fondo de Solidaridad Pensional (4 SMMLV) y el aporte adicional está pendiente de verificación oficial.",
      );
    }

    fsp = pctOf(ibc, fspParam.value);
    notes.push(
      `Aporte adicional al Fondo de Solidaridad Pensional (FSP): ${formatPercentValue(fspParam.value)} del IBC, porque la base de cotización es igual o superior a ${FSP_MIN_SMMLV} SMMLV (Ley 100 de 1993, art. 27).`,
    );

    if (ibc >= smmlv * FSP_ESCALA_MAX_SMMLV) {
      warnings.push({
        message:
          "La base de cotización es igual o superior a 16 SMMLV. El FSP tiene aportes progresivos superiores al 1 % (hasta 2 %); esta calculadora solo aplica el porcentaje base del parámetro `fsp-empleado`, así que el neto puede variar.",
        severity: "warning",
      });
    }
  } else {
    notes.push(
      `No se aplica el Fondo de Solidaridad Pensional: la base de cotización es inferior a ${FSP_MIN_SMMLV} SMMLV.`,
    );
  }

  const otras = roundPeso(input.otrasDeducciones);
  const retencion = roundPeso(input.retencionFuente);
  const totalDeducciones = roundPeso(sumMoney([salud, pension, fsp, otras, retencion]));
  const neto = roundPeso(input.salarioBruto - totalDeducciones);

  if (capped) {
    warnings.push({
      message: `La base de cotización se limitó al tope configurado de ${input.topeIbcSmmlv} SMMLV (${formatCop(topeIbc)}). Los aportes se calcularon sobre ese tope y no sobre el salario completo.`,
      severity: "warning",
    });
  }

  if (input.salarioBruto > 0 && input.salarioBruto < smmlv) {
    warnings.push({
      message:
        "El salario bruto es inferior a 1 SMMLV. Si corresponde a una jornada parcial, verifica la proporcionalidad aplicable antes de usar este resultado.",
      severity: "warning",
    });
  }

  if (neto < 0) {
    warnings.push({
      message:
        "Las deducciones superan el salario bruto: revisa las otras deducciones y la retención ingresadas.",
      severity: "danger",
    });
  }

  notes.push(
    "Redondeo: cada deducción y el salario neto se redondean al peso con HALF_UP (alejándose de cero en el caso .5). Los porcentajes se aplican sobre la base de cotización (IBC), no sobre el salario bruto cuando este supera el tope.",
  );
  notes.push(
    "La retención en la fuente y las demás deducciones son valores que ingresa la persona usuaria. Esta calculadora no determina la retención porque depende de la tabla del periodo, las deducciones autorizadas y la situación personal del trabajador.",
  );

  const breakdown: CalcResult["breakdown"] = [
    { label: "Salario bruto", value: input.salarioBruto, format: "currency" },
    { label: "Base de cotización (IBC)", value: ibc, format: "currency" },
    { label: "Salud — aporte del trabajador", value: salud, format: "currency", indent: true, note: `${formatPercentValue(saludPct)} del IBC` },
    { label: "Pensión — aporte del trabajador", value: pension, format: "currency", indent: true, note: `${formatPercentValue(pensionPct)} del IBC` },
  ];

  if (fsp > 0) {
    breakdown.push({
      label: "Fondo de Solidaridad Pensional (FSP)",
      value: fsp,
      format: "currency",
      indent: true,
    });
  }

  breakdown.push(
    { label: "Otras deducciones", value: otras, format: "currency", indent: true },
    { label: "Retención en la fuente", value: retencion, format: "currency", indent: true },
    { label: "Total deducciones", value: totalDeducciones, format: "currency", total: true },
    { label: "Salario neto", value: neto, format: "currency", total: true },
  );

  return {
    headline: [
      {
        label: "Salario neto mensual",
        value: neto,
        format: "currency",
        emphasis: "primary",
        hint: `${formatCop(totalDeducciones)} de deducciones`,
      },
      {
        label: "Total deducciones",
        value: totalDeducciones,
        format: "currency",
        emphasis: "warning",
      },
    ],
    breakdown,
    notes,
    warnings,
    summary: `Salario bruto ${formatCop(input.salarioBruto)} − deducciones ${formatCop(totalDeducciones)} = salario neto ${formatCop(neto)}`,
  };
}

export const netSalaryCalculator: CalculatorDefinition<Input> = {
  slug: "salario-neto",
  category: "laboral",
  name: "Calculadora de salario neto",
  shortDescription:
    "Calcula el salario neto después de salud, pensión, FSP y otras deducciones.",
  intro:
    "Conoce cuánto dinero recibes realmente después de los descuentos de nómina. La calculadora aplica los aportes del trabajador a salud y pensión sobre la base de cotización, suma el aporte adicional al Fondo de Solidaridad Pensional cuando corresponde y te permite incluir la retención en la fuente y otras deducciones que te practica el empleador.",
  heading: "Salario neto en Colombia: descuentos de nómina y valor a recibir",
  icon: "Wallet",
  engineKey: "net-salary",
  fields: [
    {
      name: "salarioBruto",
      label: "Salario bruto mensual",
      type: "currency",
      required: true,
      defaultValue: 3000000,
      placeholder: "3.000.000",
      help: "Salario ordinario mensual antes de deducciones.",
    },
    {
      name: "otrasDeducciones",
      label: "Otras deducciones",
      type: "currency",
      advanced: true,
      defaultValue: 0,
      help: "Libranzas, cooperativas, embargos u otros descuentos que ingresas manualmente.",
    },
    {
      name: "retencionFuente",
      label: "Retención en la fuente",
      type: "currency",
      advanced: true,
      defaultValue: 0,
      help: "Valor que te practica el empleador; esta calculadora no lo determina.",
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
      help: "Límite de la base de cotización expresado en SMMLV. Ajusta el valor si la norma aplicable fija otro tope.",
    },
  ],
  schema: inputSchema,
  params: PARAMS,
  calculate,
  formulas: [
    {
      title: "Base de cotización",
      expression: "IBC = mín(salario bruto; tope en SMMLV × SMMLV)",
      explanation:
        "Los aportes se liquidan sobre la base de cotización. Si el salario supera el tope configurado, se usa el tope.",
    },
    {
      title: "Aportes del trabajador",
      expression: "salud = IBC × salud-empleado ÷ 100; pensión = IBC × pension-empleado ÷ 100",
      explanation:
        "Cada aporte se redondea al peso con HALF_UP antes de restarlo del salario bruto.",
    },
    {
      title: "Fondo de Solidaridad Pensional",
      expression: "FSP = IBC × fsp-empleado ÷ 100, si IBC ≥ 4 SMMLV",
      explanation:
        "El aporte adicional solo se causa cuando la base de cotización alcanza el umbral legal de 4 SMMLV.",
    },
    {
      title: "Salario neto",
      expression: "neto = salario bruto − (salud + pensión + FSP + otras deducciones + retención)",
      explanation:
        "El resultado se redondea al peso con HALF_UP. La retención y las otras deducciones las ingresa la persona usuaria.",
    },
  ],
  examples: [
    {
      title: "Salario bruto de 2.000.000 sin deducciones adicionales",
      inputs: {
        salarioBruto: 2000000,
        otrasDeducciones: 0,
        retencionFuente: 0,
        topeIbcSmmlv: 25,
      },
      result: "Salud 80.000 · Pensión 80.000 · Neto 1.840.000",
      explanation:
        "Con los porcentajes del 4 % y 4 %: 2.000.000 × 4 % = 80.000 por cada aporte; el neto es 2.000.000 − 160.000.",
    },
    {
      title: "Salario bruto de 8.000.000 con FSP",
      inputs: {
        salarioBruto: 8000000,
        otrasDeducciones: 0,
        retencionFuente: 0,
        topeIbcSmmlv: 25,
      },
      result: "Salud 320.000 · Pensión 320.000 · FSP 80.000 · Neto 7.280.000",
      explanation:
        "La base supera 4 SMMLV, así que se suma el aporte del 1 % al FSP (80.000). El neto es 8.000.000 − 720.000.",
    },
    {
      title: "Salario de 2.000.000 con retención y otras deducciones",
      inputs: {
        salarioBruto: 2000000,
        otrasDeducciones: 50000,
        retencionFuente: 100000,
        topeIbcSmmlv: 25,
      },
      result: "Total deducciones 310.000 · Neto 1.690.000",
      explanation:
        "80.000 de salud + 80.000 de pensión + 50.000 + 100.000 = 310.000 de deducciones.",
    },
  ],
  faqs: [
    {
      question: "¿Qué descuentos se aplican al salario en Colombia?",
      answer:
        "Todo trabajador dependiente aporta a salud y a pensión sobre su base de cotización. Si la base es igual o superior a 4 SMMLV se suma el aporte adicional al Fondo de Solidaridad Pensional. La retención en la fuente y otras deducciones (libranzas, cooperativas, embargos) dependen de cada caso y las ingresa la persona usuaria.",
    },
    {
      question: "¿El salario neto incluye el auxilio de transporte?",
      answer:
        "No. El auxilio de transporte no es salario ni base de cotización. Si lo recibes, se suma aparte del salario neto que muestra esta calculadora.",
    },
    {
      question: "¿Por qué los aportes se calculan sobre una base distinta al salario?",
      answer:
        "Porque existe un tope legal de cotización. Cuando el salario supera ese tope, los aportes se liquidan sobre la base máxima y el excedente no cotiza. El tope es editable para que puedas ajustarlo al valor vigente que corresponda.",
    },
    {
      question: "¿La calculadora determina la retención en la fuente?",
      answer:
        "No. La retención depende de la tabla del periodo, de las deducciones autorizadas y de la situación personal del trabajador. Si ya conoces el valor que te practican, ingrésalo para obtener un neto más cercano.",
    },
    {
      question: "¿Cómo se redondean los resultados?",
      answer:
        "Cada deducción se calcula con aritmética decimal y se redondea al peso con HALF_UP. El salario neto es el salario bruto menos la suma de las deducciones ya redondeadas.",
    },
    {
      question: "¿Qué pasa si falta un parámetro legal?",
      answer:
        "El cálculo se bloquea y se indica qué parámetro falta. La calculadora nunca supone porcentajes ni el SMMLV: los toma del repositorio de parámetros legales verificados para el periodo.",
    },
  ],
  sources: [
    {
      label: "Ley 100 de 1993 — Sistema General de Seguridad Social en Salud",
      normativeRef:
        "Art. 204: monto y distribución de las cotizaciones a salud; base de cotización.",
    },
    {
      label: "Ley 100 de 1993 — Base de cotización de trabajadores dependientes",
      normativeRef:
        "Art. 18: la base de cotización es el salario mensual y no puede ser inferior al salario mínimo legal mensual vigente.",
    },
    {
      label: "Ley 100 de 1993 — Fondo de Solidaridad Pensional",
      normativeRef:
        "Art. 27: cotización adicional del 1 % a cargo de los afiliados cuya base de cotización sea igual o superior a 4 SMMLV.",
    },
    {
      label: "Parámetros legales del periodo",
      normativeRef:
        "Claves smmlv, salud-empleado, pension-empleado y fsp-empleado verificadas en el repositorio de parámetros legales de CalculaCO. Si falta una, el cálculo se bloquea.",
    },
  ],
  lastReviewedAt: "2026-12-03",
  related: ["salario-integral", "seguridad-social", "aportes-independientes", "valor-hora-laboral"],
};
