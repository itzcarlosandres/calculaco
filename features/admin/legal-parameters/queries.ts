import { todayBogotaISO } from "@/lib/dates";
import {
  findAllLegalParameters,
  findLegalParameterByKey,
  pickVersionForDate,
  type LegalParameterWithVersions,
} from "@/repositories/legal-parameters.repository";

import { decimalToNumber, toCivilDateString } from "@/features/admin/format";

/**
 * Consultas de parámetros legales para el panel.
 *
 * Se apoya en `repositories/legal-parameters.repository.ts` (única capa que
 * consulta Prisma) y normaliza fechas/valores a tipos simples para la UI.
 */

export type AdminParameterVersion = {
  id: string;
  value: number | null;
  textValue: string | null;
  status: string;
  /** Fecha civil `YYYY-MM-DD`. */
  validFrom: string;
  validTo: string | null;
  sourceName: string | null;
  sourceUrl: string | null;
  normativeRef: string | null;
  verifiedAt: string | null;
  verifiedBy: string | null;
  changeNote: string | null;
  createdAt: Date;
};

export type AdminLegalParameter = {
  key: string;
  label: string;
  description: string | null;
  unit: string;
  category: string;
  isActive: boolean;
  sortOrder: number;
  /** Versión vigente hoy en Colombia (America/Bogota). */
  current: AdminParameterVersion | null;
  versions: AdminParameterVersion[];
};

type RepositoryVersion = LegalParameterWithVersions["versions"][number];

/**
 * El repositorio tipa las versiones con los campos que declara, pero Prisma las
 * lee con `include` (fila completa): `createdAt` existe en tiempo de ejecución
 * aunque no esté en el tipo. Se amplía el tipo en lugar de omitir el dato.
 */
type RepositoryVersionWithCreatedAt = RepositoryVersion & { createdAt: Date };

function normalizeVersion(version: RepositoryVersionWithCreatedAt): AdminParameterVersion {
  return {
    id: version.id,
    value: decimalToNumber(version.value as { toString(): string } | number | null),
    textValue: version.textValue,
    status: version.status,
    validFrom: toCivilDateString(version.validFrom) ?? "",
    validTo: toCivilDateString(version.validTo),
    sourceName: version.sourceName,
    sourceUrl: version.sourceUrl,
    normativeRef: version.normativeRef,
    verifiedAt: toCivilDateString(version.verifiedAt),
    verifiedBy: version.verifiedBy,
    changeNote: version.changeNote,
    createdAt: version.createdAt,
  };
}

function normalizeParameter(row: LegalParameterWithVersions): AdminLegalParameter {
  const asOf = todayBogotaISO();
  const current = pickVersionForDate(row.versions, asOf);
  const versions = row.versions as RepositoryVersionWithCreatedAt[];

  return {
    key: row.key,
    label: row.label,
    description: row.description,
    unit: row.unit,
    category: row.category,
    isActive: row.isActive,
    sortOrder: row.sortOrder,
    current: current ? normalizeVersion(current as RepositoryVersionWithCreatedAt) : null,
    versions: versions.map(normalizeVersion),
  };
}

export async function listAdminLegalParameters(): Promise<AdminLegalParameter[]> {
  const rows = await findAllLegalParameters();
  return rows.map(normalizeParameter);
}

export async function getAdminLegalParameter(
  key: string,
): Promise<AdminLegalParameter | null> {
  const row = await findLegalParameterByKey(key);
  return row ? normalizeParameter(row) : null;
}
