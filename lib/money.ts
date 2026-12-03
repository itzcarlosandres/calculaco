import Decimal from "decimal.js";

/**
 * Aritmética monetaria para pesos colombianos (COP).
 *
 * Reglas (docs/CALCULATORS.md):
 * - Los motores trabajan en pesos (`number`) y aplican redondeo HALF_UP en los
 *   puntos definidos por cada concepto (no en pasos intermedios).
 * - Todo cálculo con tasas usa `decimal.js` para evitar el arrastre binario de
 *   los flotantes (0.1 + 0.2 !== 0.3).
 * - La presentación al usuario se hace con `Intl.NumberFormat("es-CO")`.
 */

export type Pesos = number;

const ZERO_DECIMAL = 0;

/** Redondeo monetario HALF_UP (alejándose de cero en .5). */
export function roundPeso(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return new Decimal(value).toDecimalPlaces(ZERO_DECIMAL, Decimal.ROUND_HALF_UP).toNumber();
}

/** Redondeo general HALF_UP a N decimales. */
export function roundTo(value: number, decimals: number): number {
  if (!Number.isFinite(value)) return 0;
  return new Decimal(value).toDecimalPlaces(decimals, Decimal.ROUND_HALF_UP).toNumber();
}

/**
 * Redondeo de nómina "al peso": algunos conceptos se liquidan en centavos y se
 * pagan al peso. Se expone con nombre explícito para que cada motor documente
 * si lo usa.
 */
export const roundToPeso = roundPeso;

/** Convierte un porcentaje (4 = 4%) a factor decimal (0.04). */
export function pctFactor(percent: number): number {
  return new Decimal(percent).div(100).toNumber();
}

/** Porcentaje de una base monetaria con HALF_UP al peso. */
export function pctOf(base: Pesos, percent: number): Pesos {
  return roundPeso(new Decimal(base).mul(percent).div(100).toNumber());
}

/** Aplica un recargo porcentual sobre una base. */
export function addPct(base: Pesos, percent: number): Pesos {
  return roundPeso(new Decimal(base).mul(new Decimal(1).plus(new Decimal(percent).div(100))).toNumber());
}

/** Multiplica dos valores monetarios con N decimales de salida. */
export function mulMoney(a: Pesos, b: number, decimals = 2): Pesos {
  return roundTo(new Decimal(a).mul(b).toNumber(), decimals);
}

/** Suma segura de importes monetarios. */
export function sumMoney(values: readonly Pesos[]): Pesos {
  return values.reduce((total, value) => new Decimal(total).plus(value).toNumber(), 0);
}

/** Resta segura de importes monetarios. */
export function subMoney(a: Pesos, b: Pesos): Pesos {
  return new Decimal(a).minus(b).toNumber();
}

/** División protegida: devuelve `null` si el divisor es cero. */
export function divideMoney(a: Pesos, b: Pesos, decimals = 2): Pesos | null {
  if (b === 0) return null;
  return roundTo(new Decimal(a).div(b).toNumber(), decimals);
}

const MINUS = -1;

/**
 * Interpreta texto monetario/numbero escrito por el usuario colombiano.
 * Acepta: "1234567", "1.234.567,89", "$ 1.234.567", "1,234,567.89", "-50.000".
 * Devuelve `null` si no es un número reconocible.
 */
export function parseMoneyInput(input: string | number): number | null {
  if (typeof input === "number") {
    return Number.isFinite(input) ? input : null;
  }

  const raw = input.trim();
  if (!raw) return null;

  let cleaned = raw.replace(/[^\d.,-]/g, "");
  if (!cleaned || cleaned === "-") return null;

  const negative = cleaned.startsWith("-");
  if (negative) cleaned = cleaned.slice(1);

  const dots = (cleaned.match(/\./g) ?? []).length;
  const commas = (cleaned.match(/,/g) ?? []).length;

  let normalized: string;

  if (dots > 0 && commas > 0) {
    // Formato es-CO: punto = miles, coma = decimal.
    normalized =
      dots > commas
        ? cleaned.replace(/,/g, "") // "1,234,567.89" (en-US)
        : cleaned.replace(/\./g, "").replace(",", ".");
  } else if (commas > 0) {
    // Solo comas: si el último grupo tiene 3 dígitos y hay varios grupos, son miles.
    const groups = cleaned.split(",");
    const isThousands = groups.length > 1 && groups[groups.length - 1]!.length === 3;
    normalized = isThousands ? groups.join("") : groups.join(".");
  } else if (dots > 0) {
    const groups = cleaned.split(".");
    const isThousands = groups.length > 1 && groups[groups.length - 1]!.length === 3;
    normalized = isThousands ? groups.join("") : groups.join(".");
  } else {
    normalized = cleaned;
  }

  const value = Number(normalized);
  if (!Number.isFinite(value)) return null;
  return negative ? value * MINUS : value;
}

/** Formatea pesos colombianos sin decimales (uso general en resultados). */
export function formatCop(value: number): string {
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(Number.isFinite(value) ? value : 0);
}

/** Formatea pesos colombianos con decimales (detalle de cálculo). */
export function formatCopExact(value: number, decimals = 2): string {
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(Number.isFinite(value) ? value : 0);
}
