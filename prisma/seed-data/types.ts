/**
 * Contrato de datos para el seed de parámetros legales y económicos.
 *
 * REGLA INVIOLABLE (docs/CALCULATORS.md): aquí solo entran valores corroborados
 * contra una fuente oficial. Si un valor no pudo verificarse, se registra con
 * `status: "PENDING_REVIEW"`, `value: null` y una `changeNote` que explique el
 * vacío. Nunca se inventan cifras para "completar" un año.
 */

export type SeedParamUnit =
  | "COP"
  | "PERCENT"
  | "NUMBER"
  | "DAYS"
  | "HOURS"
  | "UVT"
  | "DATE"
  | "TEXT";

export type SeedLegalParameterVersion = {
  /** Valor numérico. `null` cuando el parámetro está pendiente de verificación. */
  value: number | null;
  /** Valor textual para unidades DATE/TEXT (p. ej. JSON de calendario). */
  textValue?: string | null;
  status: "VERIFIED" | "PENDING_REVIEW";
  /** Fecha de inicio de vigencia, formato `YYYY-MM-DD`. */
  validFrom: string;
  /** Fecha de fin de vigencia exclusiva, `YYYY-MM-DD`. `null` = vigente. */
  validTo?: string | null;
  /** Nombre de la fuente oficial (p. ej. "Ministerio del Trabajo — Decreto 0156 de 2026"). */
  sourceName?: string | null;
  /** URL exacta consultada. Prohibido inventar URLs. */
  sourceUrl?: string | null;
  /** Referencia normativa (ley, decreto, artículo). */
  normativeRef?: string | null;
  /** Fecha en que se corroboró el valor, `YYYY-MM-DD`. */
  verifiedAt?: string | null;
  changeNote?: string | null;
};

export type SeedLegalParameter = {
  /** Clave estable usada por los motores de cálculo. */
  key: string;
  label: string;
  unit: SeedParamUnit;
  category:
    | "salarial"
    | "seguridad-social"
    | "jornada"
    | "tributario"
    | "calendario";
  description?: string;
  sortOrder: number;
  versions: SeedLegalParameterVersion[];
};
