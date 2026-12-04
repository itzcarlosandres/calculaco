import type { Prisma } from "@prisma/client";

import { prisma } from "@/lib/db";

/** Consultas de auditoría para el panel. */

export const AUDIT_PAGE_SIZE = 25;

export type AdminAuditFilters = {
  action?: string;
  resourceType?: string;
  actor?: string;
  from?: string;
  to?: string;
  page?: number;
};

export type AdminAuditRow = {
  id: string;
  action: string;
  resourceType: string;
  resourceId: string | null;
  actorEmail: string | null;
  actorName: string | null;
  createdAt: Date;
};

function buildWhere(filters: AdminAuditFilters): Prisma.AuditLogWhereInput {
  const from = filters.from ? new Date(`${filters.from}T00:00:00.000Z`) : null;
  const to = filters.to ? new Date(`${filters.to}T23:59:59.999Z`) : null;

  return {
    ...(filters.action ? { action: filters.action } : {}),
    ...(filters.resourceType ? { resourceType: filters.resourceType } : {}),
    ...(filters.actor
      ? {
          OR: [
            { actorEmail: { contains: filters.actor, mode: "insensitive" } },
            { actor: { name: { contains: filters.actor, mode: "insensitive" } } },
          ],
        }
      : {}),
    ...(from || to
      ? {
          createdAt: {
            ...(from ? { gte: from } : {}),
            ...(to ? { lte: to } : {}),
          },
        }
      : {}),
  };
}

export async function listAdminAuditLogs(filters: AdminAuditFilters = {}) {
  const page = Math.max(1, filters.page ?? 1);
  const where = buildWhere(filters);

  const [rows, total] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * AUDIT_PAGE_SIZE,
      take: AUDIT_PAGE_SIZE,
      select: {
        id: true,
        action: true,
        resourceType: true,
        resourceId: true,
        actorEmail: true,
        createdAt: true,
        actor: { select: { name: true } },
      },
    }),
    prisma.auditLog.count({ where }),
  ]);

  return {
    rows: rows.map((row) => ({
      id: row.id,
      action: row.action,
      resourceType: row.resourceType,
      resourceId: row.resourceId,
      actorEmail: row.actorEmail,
      actorName: row.actor?.name ?? null,
      createdAt: row.createdAt,
    })) satisfies AdminAuditRow[],
    total,
    page,
    pageSize: AUDIT_PAGE_SIZE,
  };
}

export type AdminAuditDetail = {
  id: string;
  action: string;
  resourceType: string;
  resourceId: string | null;
  actorEmail: string | null;
  actorName: string | null;
  ipHash: string | null;
  userAgent: string | null;
  before: unknown;
  after: unknown;
  createdAt: Date;
};

export async function getAdminAuditLog(id: string): Promise<AdminAuditDetail | null> {
  const row = await prisma.auditLog.findUnique({
    where: { id },
    select: {
      id: true,
      action: true,
      resourceType: true,
      resourceId: true,
      actorEmail: true,
      ipHash: true,
      userAgent: true,
      before: true,
      after: true,
      createdAt: true,
      actor: { select: { name: true } },
    },
  });

  if (!row) return null;
  return {
    id: row.id,
    action: row.action,
    resourceType: row.resourceType,
    resourceId: row.resourceId,
    actorEmail: row.actorEmail,
    actorName: row.actor?.name ?? null,
    ipHash: row.ipHash,
    userAgent: row.userAgent,
    before: row.before,
    after: row.after,
    createdAt: row.createdAt,
  };
}

/** Valores distintos para los filtros (los más frecuentes primero). */
export async function listAuditFilterOptions(): Promise<{
  actions: string[];
  resourceTypes: string[];
}> {
  const [actions, resourceTypes] = await Promise.all([
    prisma.auditLog.groupBy({
      by: ["action"],
      _count: { _all: true },
      orderBy: { _count: { action: "desc" } },
      take: 60,
    }),
    prisma.auditLog.groupBy({
      by: ["resourceType"],
      _count: { _all: true },
      orderBy: { _count: { resourceType: "desc" } },
      take: 40,
    }),
  ]);

  return {
    actions: actions.map((row) => row.action),
    resourceTypes: resourceTypes.map((row) => row.resourceType),
  };
}
