/**
 * Snapshot de parámetros legales resuelto para una fecha de cálculo.
 *
 * Es el único puente entre la base de datos (servidor) y los motores puros
 * (cliente). Un snapshot contiene todos los parámetros vigentes a una fecha,
 * de modo que la calculadora puede ejecutarse sin red y de forma determinista.
 */

export type LegalParameterStatusValue = "VERIFIED" | "PENDING_REVIEW" | "DEPRECATED";

export type LegalParameterValue = {
  key: string;
  label: string;
  unit: string;
  status: LegalParameterStatusValue;
  /** `null` cuando el parámetro está pendiente de verificación. */
  value: number | null;
  textValue: string | null;
  validFrom: string;
  validTo: string | null;
  sourceName: string | null;
  sourceUrl: string | null;
  normativeRef: string | null;
  verifiedAt: string | null;
};

export type LegalParameterSnapshot = {
  /** Fecha civil de cálculo (`YYYY-MM-DD`). */
  asOf: string;
  /** Etiqueta legible del periodo, p. ej. "2026". */
  periodLabel: string;
  values: Record<string, LegalParameterValue>;
  /** Parámetros conocidos pero sin versión vigente a la fecha. */
  missingKeys: string[];
};
