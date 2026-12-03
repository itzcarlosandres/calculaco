import { isoToCivil } from "@/lib/dates";
import type { LegalParameterSnapshot } from "@/types/legal-parameters";

import type { ParamResolver, ResolvedParam } from "../types";

/**
 * Construye el resolvedor de parámetros legales a partir de un snapshot.
 *
 * Semántica de estados:
 * - `ok`: la versión existe, está vigente y fue verificada.
 * - `pending_review`: existe una versión vigente pero no está verificada
 *   (valor nulo) → las calculadoras que la requieren se bloquean.
 * - `missing`: no hay ninguna versión vigente para la fecha solicitada.
 */

const EMPTY: ResolvedParam = {
  status: "missing",
  value: null,
  textValue: null,
  sourceUrl: null,
  validFrom: null,
};

export function createParamResolver(snapshot: LegalParameterSnapshot): ParamResolver {
  const missing = new Set(snapshot.missingKeys);

  const get = (key: string): ResolvedParam => {
    const entry = snapshot.values[key];
    if (!entry) {
      return missing.has(key) ? { ...EMPTY, status: "pending_review" } : EMPTY;
    }

    if (entry.status !== "VERIFIED" || entry.value === null) {
      return {
        status: "pending_review",
        value: null,
        textValue: entry.textValue,
        sourceUrl: entry.sourceUrl,
        validFrom: entry.validFrom,
      };
    }

    return {
      status: "ok",
      value: entry.value,
      textValue: entry.textValue,
      sourceUrl: entry.sourceUrl,
      validFrom: entry.validFrom,
    };
  };

  const requireValue = (key: string): number | null => {
    const resolved = get(key);
    return resolved.status === "ok" ? resolved.value : null;
  };

  const date = isoToCivil(snapshot.asOf);

  return {
    get,
    require: requireValue,
    valueOf(key: string): number {
      const value = requireValue(key);
      if (value === null) {
        throw new Error(
          `Parámetro legal requerido sin valor verificado: ${key} (periodo ${snapshot.periodLabel})`,
        );
      }
      return value;
    },
    has(key: string): boolean {
      return get(key).status === "ok";
    },
    periodLabel: snapshot.periodLabel,
    date,
    snapshot,
  };
}

/**
 * Snapshot vacío para pruebas que no dependen de parámetros legales o para
 * calculadoras financieras sin requisitos normativos.
 */
export function emptySnapshot(asOf: string): LegalParameterSnapshot {
  return {
    asOf,
    periodLabel: asOf.slice(0, 4),
    values: {},
    missingKeys: [],
  };
}
