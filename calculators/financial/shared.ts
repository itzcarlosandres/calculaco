import Decimal from "decimal.js";
import { z } from "zod";

import type { CalcResult } from "../types";

/**
 * Utilidades financieras compartidas por los motores de la categoría
 * «Financiera».
 *
 * Convenciones (docs/CALCULATORS.md):
 * - Las tasas viajan por el formulario como **porcentaje** (2 significa 2 %).
 *   La conversión a factor decimal (`0.02`) es explícita con
 *   `factorDesdePorcentaje` y nunca se hace con aritmética binaria.
 * - La aritmética intermedia usa `decimal.js`; el dinero se redondea HALF_UP al
 *   peso **solo** al construir filas o resultados visibles (`pesosDesdeDecimal`).
 * - Un año se modela con 12 meses de 30 días para las conversiones financieras;
 *   el año civil de interés diario usa 365 días (se documenta en cada motor).
 * - Los motores nunca devuelven `NaN` ni `Infinity`: si una entrada no permite
 *   un resultado finito, el motor devuelve un resultado vacío con `warnings`.
 */

/** Meses que tiene un año financiero. */
export const MESES_POR_ANIO = 12;
/** Días del año civil usados para tasas diarias. */
export const DIAS_POR_ANIO = 365;
/** Días que se asumen por mes en conversiones de tasas diarias. */
export const DIAS_POR_MES = 30;
/** Plazo máximo admitido por los simuladores de crédito (50 años). */
export const MAX_MESES_PRESTAMO = 600;
/** Filas máximas de una tabla de amortización visible (30 años). */
export const MAX_FILAS_AMORTIZACION = 360;
/** Puntos máximos de un gráfico; por encima se muestrea la serie. */
export const MAX_PUNTOS_GRAFICO = 60;

/** Periodos de capitalización admitidos y su número de periodos por año. */
export const PERIODOS_CAPITALIZACION = {
  mensual: 12,
  trimestral: 4,
  semestral: 2,
  anual: 1,
} as const;

export type Capitalizacion = keyof typeof PERIODOS_CAPITALIZACION;

export const CAPITALIZACION_LABELS: Record<Capitalizacion, string> = {
  mensual: "Mensual (12 veces al año)",
  trimestral: "Trimestral (4 veces al año)",
  semestral: "Semestral (2 veces al año)",
  anual: "Anual (1 vez al año)",
};

/** Tipos de tasa que aceptan los motores de crédito y ahorro. */
export type TipoTasa = "efectiva-anual" | "nominal-anual" | "periodica-mensual";

export const TIPO_TASA_LABELS: Record<TipoTasa, string> = {
  "efectiva-anual": "Efectiva anual (EA)",
  "nominal-anual": "Nominal anual con capitalización",
  "periodica-mensual": "Periódica mensual",
};

/** Tasa de interés aplicable a una forma de pago de un crédito. */
export type ModalidadPago = "cuota-fija" | "abono-constante";

export const MODALIDAD_LABELS: Record<ModalidadPago, string> = {
  "cuota-fija": "Cuota fija (anualidad vencida)",
  "abono-constante": "Abono constante a capital",
};

/** Entrada booleana tolerante: acepta boolean o texto de formulario. */
export const booleanInput = z.union([z.boolean(), z.stringbool()]);

/** Convierte un porcentaje (2 = 2 %) en factor decimal (0.02). */
export function factorDesdePorcentaje(porcentaje: number): Decimal {
  return new Decimal(porcentaje).div(100);
}

/** Convierte un factor decimal (0.02) en porcentaje (2). */
export function porcentajeDesdeFactor(factor: Decimal): number {
  return factor.mul(100).toNumber();
}

/** Redondea un `Decimal` a pesos con HALF_UP (alejándose de cero en .5). */
export function pesosDesdeDecimal(value: Decimal): number {
  if (!value.isFinite()) return 0;
  return value.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();
}

/** Número de periodos de capitalización por año de una periodicidad dada. */
export function periodosPorAnio(capitalizacion: Capitalizacion): number {
  return PERIODOS_CAPITALIZACION[capitalizacion];
}

/**
 * Deriva la tasa efectiva de un periodo a partir de una tasa efectiva anual:
 * `i_per = (1 + EA)^(1/n) − 1`.
 *
 * Devuelve `null` cuando la tasa no es convertible (1 + EA ≤ 0), es decir,
 * cuando el usuario ingresó una tasa menor o igual a −100 %.
 */
export function eaATasaPeriodica(
  tasaEAPorcentaje: number,
  periodosAlAnio: number,
): Decimal | null {
  if (!Number.isFinite(tasaEAPorcentaje) || periodosAlAnio <= 0) return null;
  const base = new Decimal(1).plus(factorDesdePorcentaje(tasaEAPorcentaje));
  if (base.lte(0)) return null;
  return base.pow(new Decimal(1).div(periodosAlAnio)).minus(1);
}

/** Tasa efectiva anual a partir de una tasa periódica: `EA = (1 + i_per)^n − 1`. */
export function tasaPeriodicaAEA(
  tasaPeriodicaPorcentaje: number,
  periodosAlAnio: number,
): Decimal | null {
  if (!Number.isFinite(tasaPeriodicaPorcentaje) || periodosAlAnio <= 0) return null;
  const base = new Decimal(1).plus(factorDesdePorcentaje(tasaPeriodicaPorcentaje));
  if (base.lte(0)) return null;
  return base.pow(periodosAlAnio).minus(1);
}

/**
 * Convierte cualquier tipo de tasa a una **tasa efectiva mensual**.
 *
 * - `periodica-mensual`: se usa tal cual.
 * - `efectiva-anual`: `(1 + EA)^(1/12) − 1`.
 * - `nominal-anual`: `i_per = nominal ÷ n` y luego se lleva a mensual con
 *   `(1 + i_per)^(n/12) − 1` (donde n depende de la capitalización elegida).
 *
 * Devuelve `null` cuando la tasa no permite una conversión válida.
 */
export function convertirATasaMensual(params: {
  tasaPorcentaje: number;
  tipoTasa: TipoTasa;
  capitalizacion: Capitalizacion;
}): Decimal | null {
  const { tasaPorcentaje, tipoTasa } = params;
  if (!Number.isFinite(tasaPorcentaje)) return null;

  if (tipoTasa === "periodica-mensual") {
    const mensual = factorDesdePorcentaje(tasaPorcentaje);
    return mensual.lte(-1) ? null : mensual;
  }

  if (tipoTasa === "efectiva-anual") {
    return eaATasaPeriodica(tasaPorcentaje, MESES_POR_ANIO);
  }

  const periodos = periodosPorAnio(params.capitalizacion);
  const tasaPeriodo = factorDesdePorcentaje(tasaPorcentaje).div(periodos);
  if (tasaPeriodo.lte(-1)) return null;
  return new Decimal(1)
    .plus(tasaPeriodo)
    .pow(new Decimal(periodos).div(MESES_POR_ANIO))
    .minus(1);
}

/**
 * Cuota fija de una anualidad vencida (sistema francés):
 * `cuota = P × i ÷ (1 − (1 + i)^−n)`.
 *
 * Con tasa cero se reparte el capital en partes iguales: `cuota = P ÷ n`.
 */
export function cuotaFija(
  monto: Decimal,
  tasaPeriodica: Decimal,
  meses: number,
): Decimal {
  if (meses <= 0) return new Decimal(0);
  if (tasaPeriodica.isZero()) return monto.div(meses);
  const descuento = new Decimal(1).plus(tasaPeriodica).pow(-meses);
  const denominador = new Decimal(1).minus(descuento);
  if (denominador.isZero()) return new Decimal(0);
  return monto.mul(tasaPeriodica).div(denominador);
}

/** Fila de una tabla de amortización, ya redondeada al peso. */
export type FilaAmortizacion = {
  periodo: number;
  /** Pago a capital + intereses (sin seguros). */
  cuota: number;
  interes: number;
  abonoCapital: number;
  /** Saldo insoluto al cierre del periodo. */
  saldo: number;
  /** Seguros opcionales del periodo. */
  seguro: number;
  /** Cuota total que paga el usuario (crédito + seguros). */
  totalCuota: number;
};

export type TablaAmortizacion = {
  filas: FilaAmortizacion[];
  /** Cuota fija del crédito; `null` en la modalidad de abono constante. */
  cuotaFijaCredito: number | null;
  /** Abono mensual a capital; `null` en la modalidad de cuota fija. */
  abonoConstante: number | null;
  totalIntereses: number;
  totalSeguros: number;
  totalPagado: number;
};

/**
 * Construye la tabla de amortización completa de un crédito.
 *
 * Redondeo (documentado en cada motor):
 * - Interés del periodo = saldo insoluto × tasa periódica, HALF_UP al peso.
 * - Abono a capital = cuota − interés (cuota fija) o monto ÷ n (abono constante).
 * - La **última cuota** se recalcula con el saldo remanente para que la tabla
 *   cierre exactamente en cero; por eso puede diferir unos pesos del resto.
 *
 * Devuelve `null` si el dominio no produce una tabla finita (monto negativo,
 * tasa ≤ −100 % o cuota que no alcanza a cubrir los intereses).
 */
export function construirTablaAmortizacion(params: {
  monto: Decimal;
  tasaPeriodica: Decimal;
  meses: number;
  modalidad: ModalidadPago;
  seguroPorcentajeSaldo?: Decimal;
  seguroValorFijo?: Decimal;
}): TablaAmortizacion | null {
  const { monto, tasaPeriodica, meses, modalidad } = params;
  if (!monto.isFinite() || monto.lt(0)) return null;
  if (!tasaPeriodica.isFinite() || tasaPeriodica.lte(-1)) return null;
  if (!Number.isInteger(meses) || meses < 1) return null;

  const seguroPorcentaje = params.seguroPorcentajeSaldo ?? new Decimal(0);
  const seguroFijo = params.seguroValorFijo ?? new Decimal(0);

  const cuotaExacta =
    modalidad === "cuota-fija" ? cuotaFija(monto, tasaPeriodica, meses) : null;
  if (cuotaExacta && !cuotaExacta.isFinite()) return null;

  const cuotaCredito = cuotaExacta ? pesosDesdeDecimal(cuotaExacta) : 0;
  const abonoConstante =
    modalidad === "abono-constante" ? pesosDesdeDecimal(monto.div(meses)) : 0;

  if (monto.gt(0) && modalidad === "cuota-fija" && cuotaCredito <= 0) return null;

  const filas: FilaAmortizacion[] = [];
  let saldo = monto;
  let totalIntereses = 0;
  let totalSeguros = 0;
  let totalPagado = 0;

  for (let periodo = 1; periodo <= meses; periodo += 1) {
    const esUltimo = periodo === meses;
    const interes = pesosDesdeDecimal(saldo.mul(tasaPeriodica));
    let abonoCapital: number;
    let cuota: number;

    if (esUltimo) {
      // La última cuota ajusta el saldo a cero.
      abonoCapital = pesosDesdeDecimal(saldo);
      cuota = abonoCapital + interes;
    } else if (modalidad === "cuota-fija") {
      cuota = cuotaCredito;
      abonoCapital = cuota - interes;
    } else {
      abonoCapital = Math.min(abonoConstante, pesosDesdeDecimal(saldo));
      cuota = abonoCapital + interes;
    }

    // Una cuota que no amortiza capital haría la tabla infinita.
    if (!esUltimo && monto.gt(0) && abonoCapital <= 0) return null;

    const seguro =
      pesosDesdeDecimal(saldo.mul(seguroPorcentaje)) +
      pesosDesdeDecimal(seguroFijo);
    const totalCuota = cuota + seguro;

    saldo = esUltimo ? new Decimal(0) : saldo.minus(abonoCapital);

    filas.push({
      periodo,
      cuota,
      interes,
      abonoCapital,
      saldo: pesosDesdeDecimal(saldo),
      seguro,
      totalCuota,
    });

    totalIntereses += interes;
    totalSeguros += seguro;
    totalPagado += totalCuota;
  }

  return {
    filas,
    cuotaFijaCredito: cuotaExacta ? cuotaCredito : null,
    abonoConstante: modalidad === "abono-constante" ? abonoConstante : null,
    totalIntereses,
    totalSeguros,
    totalPagado,
  };
}

/**
 * Muestrea una tabla de amortización para un gráfico legible.
 * Conserva el primer punto, un paso regular y el último punto, de modo que las
 * etiquetas y las series siempre tengan la misma longitud.
 */
export function muestrearFilas(
  filas: readonly FilaAmortizacion[],
  maxPuntos = MAX_PUNTOS_GRAFICO,
): FilaAmortizacion[] {
  if (filas.length <= maxPuntos) return [...filas];
  // Se reserva un punto para el último periodo y se elige un paso que nunca
  // supere `maxPuntos` en total.
  const paso = Math.max(1, Math.ceil((filas.length - 1) / (maxPuntos - 1)));
  return filas.filter(
    (fila, indice) => indice % paso === 0 || indice === filas.length - 1,
  );
}

/**
 * Resultado vacío con una advertencia de dominio.
 *
 * Se usa cuando la entrada es matemáticamente imposible (plazo cero, tasa
 * menor o igual a −100 %, etc.). Nunca se devuelve `NaN` ni una cifra estimada:
 * el usuario ve el motivo y corrige la entrada.
 */
export function resultadoNoCalculable(mensaje: string): CalcResult {
  return {
    headline: [],
    breakdown: [],
    notes: [],
    warnings: [{ message: mensaje, severity: "danger" }],
  };
}
