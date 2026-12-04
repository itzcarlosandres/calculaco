import Decimal from "decimal.js";
import { z } from "zod";

import { daysInMonth } from "@/lib/dates";

import {
  blockedResult,
  gateParameters,
  type CalcContext,
  type CalcResult,
  type ParamRequirement,
} from "../types";

/**
 * Utilidades compartidas por los motores laborales del grupo B.
 *
 * Reglas que aplican a todos los motores de este grupo:
 * - Los motores son funciones puras: no importan Next.js, Prisma, red ni IA.
 * - Ningún valor legal se supone: si un parámetro obligatorio no está verificado,
 *   el resultado se bloquea con `blockedForParams` / `blockedIfMissing`.
 * - Los importes monetarios se calculan con `decimal.js` y se redondean HALF_UP
 *   al peso (alejándose de cero en el caso .5), criterio documentado en `notes`.
 * - El mes de nómina colombiano se liquida con 30 días.
 */

/** Días del mes comercial que usa la nómina colombiana. */
export const PAYROLL_MONTH_DAYS = 30;

/** Máximo de días de incapacidad que reconoce el sistema (CST art. 227). */
export const MAX_DISABILITY_DAYS = 180;

export function isCalendarDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1900 || year > 2200) return false;
  if (month < 1 || month > 12) return false;
  return day >= 1 && day <= daysInMonth(year, month);
}

/** Fecha civil `AAAA-MM-DD` validada contra el calendario (no solo el formato). */
export const civilDateSchema = z
  .string()
  .trim()
  .refine(isCalendarDate, "Usa una fecha válida en formato AAAA-MM-DD.");

/**
 * Construye un resultado bloqueado a partir de las claves indicadas.
 * Distingue parámetros inexistentes (`missing`) de los pendientes de revisión.
 */
export function blockedForParams(
  context: CalcContext,
  keys: readonly string[],
  message?: string,
): CalcResult {
  const missing: string[] = [];
  const pending: string[] = [];

  for (const key of keys) {
    const resolved = context.get(key);
    if (resolved.status === "missing") missing.push(key);
    if (resolved.status === "pending_review") pending.push(key);
  }

  const onlyMissing = missing.length > 0 && pending.length === 0;
  const onlyPending = pending.length > 0 && missing.length === 0;
  const reason =
    message ??
    (onlyMissing
      ? "Esta calculadora necesita parámetros legales que no están registrados para el periodo seleccionado."
      : onlyPending
        ? "Esta calculadora necesita parámetros legales pendientes de verificación oficial para el periodo seleccionado."
        : "Esta calculadora necesita parámetros legales faltantes o pendientes de verificación oficial para el periodo seleccionado.");

  return blockedResult([...pending, ...missing], reason);
}

/**
 * Evalúa los requisitos obligatorios con `gateParameters`; si alguno no está
 * disponible devuelve el resultado bloqueado, y si están todos devuelve `null`.
 *
 * Los requisitos con `required: false` se omiten aquí: quien tenga parámetros
 * condicionales debe validarlos explícitamente en su motor.
 */
export function blockedIfMissing(
  context: CalcContext,
  requirements: readonly ParamRequirement[],
  message?: string,
): CalcResult | null {
  const gate = gateParameters(requirements, context);
  if (gate.ok) return null;
  return blockedForParams(context, [...gate.pending, ...gate.missing], message);
}

function roundHalfUpToPeso(value: Decimal): number {
  return value.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();
}

/**
 * Importe proporcional: `amount × percent / 100 × days / monthDays`, con
 * redondeo HALF_UP al peso. Sirve para subsidios de incapacidad, días de
 * indemnización y cualquier prorrateo por días.
 */
export function proportionalAmount(
  amount: number,
  percent: number,
  days: number,
  monthDays: number = PAYROLL_MONTH_DAYS,
): number {
  if (
    !Number.isFinite(amount) ||
    !Number.isFinite(percent) ||
    !Number.isFinite(days) ||
    !Number.isFinite(monthDays) ||
    monthDays <= 0
  ) {
    return 0;
  }

  return roundHalfUpToPeso(
    new Decimal(amount)
      .mul(percent)
      .div(100)
      .mul(days)
      .div(monthDays),
  );
}

/**
 * Valor de una hora: `monthlySalary / monthlyHours × (1 + surchargePercent/100)`,
 * con redondeo HALF_UP al peso. `surchargePercent = 0` devuelve la hora ordinaria.
 */
export function hourValue(
  monthlySalary: number,
  monthlyHours: number,
  surchargePercent = 0,
): number {
  if (
    !Number.isFinite(monthlySalary) ||
    !Number.isFinite(monthlyHours) ||
    !Number.isFinite(surchargePercent) ||
    monthlyHours <= 0
  ) {
    return 0;
  }

  return roundHalfUpToPeso(
    new Decimal(monthlySalary)
      .div(monthlyHours)
      .mul(new Decimal(100).plus(surchargePercent))
      .div(100),
  );
}
