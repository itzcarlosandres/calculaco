import { todayBogotaISO } from "@/lib/dates";
import {
  buildLegalParameterSnapshot,
  findAvailableParameterYears,
  findAllLegalParameters,
} from "@/repositories/legal-parameters.repository";
import type { LegalParameterSnapshot } from "@/types/legal-parameters";

/**
 * Lógica de negocio de parámetros legales.
 *
 * El snapshot es la única representación que consumen los motores de cálculo:
 * contiene todos los valores vigentes a una fecha y permite ejecutar la
 * calculadora sin acceso a base de datos (cliente o pruebas).
 */

export async function getLegalParameterSnapshot(
  asOf: string = todayBogotaISO(),
): Promise<LegalParameterSnapshot> {
  return buildLegalParameterSnapshot(asOf);
}

export async function getLegalParameterYears(): Promise<number[]> {
  return findAvailableParameterYears();
}

export async function listLegalParameters() {
  return findAllLegalParameters();
}

/** Parámetros obligatorios que están pendientes de verificación. */
export async function getPendingLegalParameters(
  asOf: string = todayBogotaISO(),
) {
  const snapshot = await getLegalParameterSnapshot(asOf);
  return Object.values(snapshot.values)
    .filter((value) => value.status !== "VERIFIED" || value.value === null)
    .map((value) => ({
      key: value.key,
      label: value.label,
      status: value.status,
    }));
}
