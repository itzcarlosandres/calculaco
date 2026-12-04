import { prisma } from "@/lib/db";

import { decimalToNumber, toCivilDateString } from "@/features/admin/format";

/** Consultas de indicadores económicos para el panel. */

export type AdminIndicatorValue = {
  id: string;
  value: number;
  periodLabel: string;
  validFrom: string;
  sourceUrl: string | null;
  verifiedAt: string | null;
  createdAt: Date;
};

export type AdminIndicator = {
  id: string;
  key: string;
  name: string;
  unit: string;
  description: string | null;
  sourceName: string;
  sourceUrl: string | null;
  isActive: boolean;
  sortOrder: number;
  latest: AdminIndicatorValue | null;
  valueCount: number;
  values: AdminIndicatorValue[];
};

function normalizeValue(row: {
  id: string;
  value: { toString(): string } | number;
  periodLabel: string;
  validFrom: Date;
  sourceUrl: string | null;
  verifiedAt: Date | null;
  createdAt: Date;
}): AdminIndicatorValue {
  return {
    id: row.id,
    value: decimalToNumber(row.value) ?? 0,
    periodLabel: row.periodLabel,
    validFrom: toCivilDateString(row.validFrom) ?? "",
    sourceUrl: row.sourceUrl,
    verifiedAt: toCivilDateString(row.verifiedAt),
    createdAt: row.createdAt,
  };
}

export async function listAdminIndicators(): Promise<AdminIndicator[]> {
  const rows = await prisma.economicIndicator.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: {
      values: { orderBy: { validFrom: "desc" }, take: 1 },
      _count: { select: { values: true } },
    },
  });

  return rows.map((row) => ({
    id: row.id,
    key: row.key,
    name: row.name,
    unit: row.unit,
    description: row.description,
    sourceName: row.sourceName,
    sourceUrl: row.sourceUrl,
    isActive: row.isActive,
    sortOrder: row.sortOrder,
    latest: row.values[0] ? normalizeValue(row.values[0]) : null,
    valueCount: row._count.values,
    values: row.values.map(normalizeValue),
  }));
}

export async function getAdminIndicator(key: string): Promise<AdminIndicator | null> {
  const row = await prisma.economicIndicator.findUnique({
    where: { key },
    include: {
      values: { orderBy: { validFrom: "desc" }, take: 50 },
      _count: { select: { values: true } },
    },
  });

  if (!row) return null;

  return {
    id: row.id,
    key: row.key,
    name: row.name,
    unit: row.unit,
    description: row.description,
    sourceName: row.sourceName,
    sourceUrl: row.sourceUrl,
    isActive: row.isActive,
    sortOrder: row.sortOrder,
    latest: row.values[0] ? normalizeValue(row.values[0]) : null,
    valueCount: row._count.values,
    values: row.values.map(normalizeValue),
  };
}
