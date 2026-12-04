import { prisma } from "@/lib/db";

/** Consultas de respaldos para el panel. */

export const BACKUPS_PAGE_SIZE = 15;

export type AdminBackupRow = {
  id: string;
  filename: string;
  kind: string;
  status: string;
  sizeBytes: number | null;
  checksum: string | null;
  storagePath: string;
  notes: string | null;
  startedAt: Date;
  finishedAt: Date | null;
  createdAt: Date;
  createdByName: string | null;
};

export type AdminBackupsResult = {
  rows: AdminBackupRow[];
  total: number;
  page: number;
  pageSize: number;
  running: number;
  completed: number;
  failed: number;
  lastCompleted: AdminBackupRow | null;
};

function toRow(row: {
  id: string;
  filename: string;
  kind: string;
  status: string;
  sizeBytes: bigint | null;
  checksum: string | null;
  storagePath: string;
  notes: string | null;
  startedAt: Date;
  finishedAt: Date | null;
  createdAt: Date;
  createdBy: { name: string } | null;
}): AdminBackupRow {
  return {
    id: row.id,
    filename: row.filename,
    kind: row.kind,
    status: row.status,
    sizeBytes: row.sizeBytes === null ? null : Number(row.sizeBytes),
    checksum: row.checksum,
    storagePath: row.storagePath,
    notes: row.notes,
    startedAt: row.startedAt,
    finishedAt: row.finishedAt,
    createdAt: row.createdAt,
    createdByName: row.createdBy?.name ?? null,
  };
}

export async function listAdminBackups(page = 1): Promise<AdminBackupsResult> {
  const currentPage = Math.max(1, page);
  const select = {
    id: true,
    filename: true,
    kind: true,
    status: true,
    sizeBytes: true,
    checksum: true,
    storagePath: true,
    notes: true,
    startedAt: true,
    finishedAt: true,
    createdAt: true,
    createdBy: { select: { name: true } },
  } as const;

  const [rows, total, groups, lastCompleted] = await Promise.all([
    prisma.backupRecord.findMany({
      orderBy: { createdAt: "desc" },
      skip: (currentPage - 1) * BACKUPS_PAGE_SIZE,
      take: BACKUPS_PAGE_SIZE,
      select,
    }),
    prisma.backupRecord.count(),
    prisma.backupRecord.groupBy({ by: ["status"], _count: { _all: true } }),
    prisma.backupRecord.findFirst({
      where: { status: "COMPLETED" },
      orderBy: { finishedAt: "desc" },
      select,
    }),
  ]);

  const countOf = (status: string) =>
    groups.find((group) => group.status === status)?._count._all ?? 0;

  return {
    rows: rows.map(toRow),
    total,
    page: currentPage,
    pageSize: BACKUPS_PAGE_SIZE,
    running: countOf("RUNNING"),
    completed: countOf("COMPLETED"),
    failed: countOf("FAILED"),
    lastCompleted: lastCompleted ? toRow(lastCompleted) : null,
  };
}

/** Respaldo en ejecución no vencido (evita lanzar dos a la vez). */
export async function findActiveBackup(): Promise<{ id: string; filename: string; startedAt: Date } | null> {
  return prisma.backupRecord.findFirst({
    where: { status: "RUNNING" },
    orderBy: { startedAt: "desc" },
    select: { id: true, filename: true, startedAt: true },
  });
}
