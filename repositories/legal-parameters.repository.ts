import { prisma } from "@/lib/db";
import { buildSafeRead } from "@/lib/build-safe";
import type {
  LegalParameterSnapshot,
  LegalParameterValue,
} from "@/types/legal-parameters";

/**
 * Acceso a datos de parámetros legales.
 *
 * Regla: un parámetro está "vigente" para una fecha si `validFrom <= fecha` y
 * (`validTo` es nulo o `validTo > fecha`). Las fechas son civiles (YYYY-MM-DD),
 * por lo que se compara contra instantes normalizados a medianoche UTC.
 */

export type LegalParameterWithVersions = {
  id: string;
  key: string;
  label: string;
  description: string | null;
  unit: string;
  category: string;
  isActive: boolean;
  sortOrder: number;
  versions: Array<{
    id: string;
    value: unknown;
    textValue: string | null;
    status: string;
    validFrom: Date;
    validTo: Date | null;
    sourceName: string | null;
    sourceUrl: string | null;
    normativeRef: string | null;
    verifiedAt: Date | null;
    verifiedBy: string | null;
    changeNote: string | null;
  }>;
};

function toDateOnly(iso: string): Date {
  return new Date(`${iso.slice(0, 10)}T00:00:00.000Z`);
}

/** Versión vigente de un parámetro para una fecha (o `null`). */
export function pickVersionForDate<T extends { validFrom: Date; validTo: Date | null }>(
  versions: readonly T[],
  asOf: string,
): T | null {
  const target = toDateOnly(asOf).getTime();
  let candidate: T | null = null;

  for (const version of versions) {
    const from = version.validFrom.getTime();
    const to = version.validTo ? version.validTo.getTime() : Number.POSITIVE_INFINITY;
    if (target >= from && target < to) {
      if (!candidate || version.validFrom.getTime() > candidate.validFrom.getTime()) {
        candidate = version;
      }
    }
  }

  return candidate;
}

export async function findAllLegalParameters(): Promise<LegalParameterWithVersions[]> {
  return buildSafeRead(
    "findAllLegalParameters",
    async () => {
  const rows = await prisma.legalParameter.findMany({
    orderBy: [{ category: "asc" }, { sortOrder: "asc" }, { key: "asc" }],
    include: {
      versions: { orderBy: { validFrom: "desc" } },
    },
  });

  return rows as unknown as LegalParameterWithVersions[];
},
    [],
  );
}

export async function findLegalParameterByKey(
  key: string,
): Promise<LegalParameterWithVersions | null> {
  return buildSafeRead(
    "findLegalParameterByKey",
    async () => {
  const row = await prisma.legalParameter.findUnique({
    where: { key },
    include: { versions: { orderBy: { validFrom: "desc" } } },
  });
  return (row as unknown as LegalParameterWithVersions | null) ?? null;
},
    null,
  );
}

/**
 * Construye el snapshot de parámetros vigentes a una fecha.
 * `missingKeys` lista parámetros activos sin versión vigente (las calculadoras
 * que los requieran deben bloquearse).
 */
export async function buildLegalParameterSnapshot(
  asOf: string,
): Promise<LegalParameterSnapshot> {
  return buildSafeRead(
    "buildLegalParameterSnapshot",
    async () => {
  const parameters = await findAllLegalParameters();
  return buildSnapshotFromRows(parameters, asOf);
},
    { asOf: asOf.slice(0, 10), periodLabel: asOf.slice(0, 4), values: {}, missingKeys: [] },
  );
}

export function buildSnapshotFromRows(
  parameters: readonly LegalParameterWithVersions[],
  asOf: string,
): LegalParameterSnapshot {
  const values: Record<string, LegalParameterValue> = {};
  const missingKeys: string[] = [];

  for (const parameter of parameters) {
    if (!parameter.isActive) continue;

    const version = pickVersionForDate(parameter.versions, asOf);
    if (!version) {
      missingKeys.push(parameter.key);
      continue;
    }

    const numericValue =
      version.value === null || version.value === undefined
        ? null
        : Number(version.value);

    values[parameter.key] = {
      key: parameter.key,
      label: parameter.label,
      unit: parameter.unit,
      status: version.status as LegalParameterValue["status"],
      value: Number.isFinite(numericValue as number) ? numericValue : null,
      textValue: version.textValue,
      validFrom: version.validFrom.toISOString().slice(0, 10),
      validTo: version.validTo ? version.validTo.toISOString().slice(0, 10) : null,
      sourceName: version.sourceName,
      sourceUrl: version.sourceUrl,
      normativeRef: version.normativeRef,
      verifiedAt: version.verifiedAt ? version.verifiedAt.toISOString().slice(0, 10) : null,
    };
  }

  return {
    asOf: asOf.slice(0, 10),
    periodLabel: asOf.slice(0, 4),
    values,
    missingKeys,
  };
}

/** Años con al menos una versión registrada (para el selector histórico). */
export async function findAvailableParameterYears(): Promise<number[]> {
  return buildSafeRead(
    "findAvailableParameterYears",
    async () => {
  const rows = await prisma.legalParameterVersion.findMany({
    select: { validFrom: true },
    orderBy: { validFrom: "desc" },
  });

  const years = new Set<number>();
  for (const row of rows) years.add(row.validFrom.getUTCFullYear());
  return [...years].sort((a, b) => b - a);
},
    [],
  );
}
