import { prisma } from "@/lib/db";
import { settle } from "@/lib/utils";

/**
 * Consultas agregadas del dashboard del panel.
 *
 * Acceso a Prisma encapsulado aquí (módulo de servidor) para no dispersar
 * consultas por los componentes. Cada métrica se resuelve con `settle` para que
 * un fallo puntual (o una tabla vacía) no tumbe el dashboard completo: en ese
 * caso se muestra un estado vacío honesto en lugar de cifras inventadas.
 */

const ACTIVITY_WINDOW_DAYS = 30;
const WORKER_STALE_MS = 5 * 60 * 1000;

function windowStart(days = ACTIVITY_WINDOW_DAYS): Date {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000);
}

async function safe<T>(operation: Promise<T>, fallback: T, label: string): Promise<T> {
  const result = await settle(operation);
  if (result.ok) return result.value;
  if (process.env.NODE_ENV !== "production") {
    console.warn(`[dashboard] no se pudo leer ${label}:`, result.error);
  }
  return fallback;
}

const EMPTY_GROUPS: Array<{ key: string; count: number }> = [];

export type DashboardData = {
  generatedAt: Date;
  calculators: {
    total: number;
    published: number;
    draft: number;
    archived: number;
  };
  categories: { calculator: number; blog: number };
  articles: { total: number; byStatus: Array<{ status: string; count: number }> };
  legalParameters: {
    total: number;
    pendingVersions: number;
    withoutCurrentVersion: number;
  };
  analytics: {
    events: number;
    byKind: Array<{ kind: string; count: number }>;
    topCalculators: Array<{ slug: string; count: number }>;
  };
  searches: {
    total: number;
    top: Array<{ normalized: string; count: number }>;
  };
  ai: {
    jobsByStatus: Array<{ status: string; count: number }>;
    jobsLast30d: number;
    tokensIn: number;
    tokensOut: number;
    costUsd: number;
  };
  system: {
    databaseOk: boolean;
    latencyMs: number;
    workerLastHeartbeatAt: Date | null;
    workerAlive: boolean;
  };
  recentAudit: Array<{
    id: string;
    action: string;
    resourceType: string;
    resourceId: string | null;
    actorName: string | null;
    actorEmail: string | null;
    createdAt: Date;
  }>;
};

export async function getDashboardData(): Promise<DashboardData> {
  const since = windowStart();

  const [
    calculatorGroups,
    categoryGroups,
    articleGroups,
    legalParameterTotal,
    pendingLegalVersions,
    analyticsEvents,
    analyticsByKind,
    topCalculators,
    searchTotal,
    topSearches,
    aiJobGroups,
    aiJobsLast30d,
    aiUsage,
    heartbeat,
    recentAudit,
    health,
  ] = await Promise.all([
    safe(
      prisma.calculator
        .groupBy({ by: ["status"], where: { deletedAt: null }, _count: { _all: true } })
        .then((rows) =>
          rows.map((row) => ({ key: String(row.status), count: row._count._all })),
        ),
      EMPTY_GROUPS,
      "calculadoras",
    ),
    safe(
      prisma.category
        .groupBy({ by: ["kind"], where: { isActive: true }, _count: { _all: true } })
        .then((rows) =>
          rows.map((row) => ({ key: String(row.kind), count: row._count._all })),
        ),
      EMPTY_GROUPS,
      "categorías",
    ),
    safe(
      prisma.article
        .groupBy({ by: ["status"], where: { deletedAt: null }, _count: { _all: true } })
        .then((rows) =>
          rows.map((row) => ({ key: String(row.status), count: row._count._all })),
        ),
      EMPTY_GROUPS,
      "artículos",
    ),
    safe(prisma.legalParameter.count(), 0, "parámetros legales"),
    safe(
      prisma.legalParameterVersion.count({ where: { status: "PENDING_REVIEW" } }),
      0,
      "versiones pendientes de parámetros",
    ),
    safe(
      prisma.analyticsEvent.count({ where: { createdAt: { gte: since } } }),
      0,
      "eventos de analítica",
    ),
    safe(
      prisma.analyticsEvent
        .groupBy({
          by: ["kind"],
          where: { createdAt: { gte: since } },
          _count: { _all: true },
          orderBy: { _count: { kind: "desc" } },
          take: 6,
        })
        .then((rows) => rows.map((row) => ({ key: row.kind, count: row._count._all }))),
      EMPTY_GROUPS,
      "eventos por tipo",
    ),
    safe(
      prisma.analyticsEvent
        .groupBy({
          by: ["calculatorSlug"],
          where: { createdAt: { gte: since }, calculatorSlug: { not: null } },
          _count: { _all: true },
          orderBy: { _count: { calculatorSlug: "desc" } },
          take: 8,
        })
        .then((rows) =>
          rows
            .filter((row): row is typeof row & { calculatorSlug: string } =>
              Boolean(row.calculatorSlug),
            )
            .map((row) => ({ slug: row.calculatorSlug, count: row._count._all })),
        ),
      [] as Array<{ slug: string; count: number }>,
      "calculadoras más usadas",
    ),
    safe(
      prisma.searchLog.count({ where: { createdAt: { gte: since } } }),
      0,
      "búsquedas",
    ),
    safe(
      prisma.searchLog
        .groupBy({
          by: ["normalized"],
          where: { createdAt: { gte: since } },
          _count: { _all: true },
          orderBy: { _count: { normalized: "desc" } },
          take: 8,
        })
        .then((rows) =>
          rows.map((row) => ({
            normalized: row.normalized,
            count: row._count._all,
          })),
        ),
      [] as Array<{ normalized: string; count: number }>,
      "búsquedas populares",
    ),
    safe(
      prisma.aIJob
        .groupBy({ by: ["status"], _count: { _all: true } })
        .then((rows) =>
          rows.map((row) => ({ key: String(row.status), count: row._count._all })),
        ),
      EMPTY_GROUPS,
      "trabajos de IA",
    ),
    safe(
      prisma.aIJob.count({ where: { createdAt: { gte: since } } }),
      0,
      "trabajos de IA recientes",
    ),
    safe(
      prisma.aIUsage
        .aggregate({
          where: { createdAt: { gte: since } },
          _sum: { tokensIn: true, tokensOut: true, costUsd: true },
        })
        .then((aggregate) => ({
          tokensIn: aggregate._sum.tokensIn ?? 0,
          tokensOut: aggregate._sum.tokensOut ?? 0,
          costUsd: aggregate._sum.costUsd
            ? Number(aggregate._sum.costUsd.toString())
            : 0,
        })),
      { tokensIn: 0, tokensOut: 0, costUsd: 0 },
      "consumo de IA",
    ),
    safe(
      prisma.siteSetting.findUnique({ where: { key: "worker.lastHeartbeatAt" } }),
      null,
      "latido del worker",
    ),
    safe(
      prisma.auditLog
        .findMany({
          take: 8,
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            action: true,
            resourceType: true,
            resourceId: true,
            actorEmail: true,
            createdAt: true,
            actor: { select: { name: true, email: true } },
          },
        })
        .then((rows) =>
          rows.map((row) => ({
            id: row.id,
            action: row.action,
            resourceType: row.resourceType,
            resourceId: row.resourceId,
            actorName: row.actor?.name ?? null,
            actorEmail: row.actorEmail ?? row.actor?.email ?? null,
            createdAt: row.createdAt,
          })),
        ),
      [],
      "auditoría reciente",
    ),
    safe(
      (async () => {
        const startedAt = Date.now();
        await prisma.$queryRaw`SELECT 1`;
        return { ok: true, latencyMs: Date.now() - startedAt };
      })(),
      { ok: false, latencyMs: 0 },
      "salud de la base de datos",
    ),
  ]);

  const countKey = (groups: Array<{ key: string; count: number }>, key: string) =>
    groups.find((group) => group.key === key)?.count ?? 0;

  const heartbeatValue =
    heartbeat && typeof heartbeat.value === "string" ? heartbeat.value : null;
  const workerLastHeartbeatAt = heartbeatValue ? new Date(heartbeatValue) : null;
  const workerAlive = workerLastHeartbeatAt
    ? Date.now() - workerLastHeartbeatAt.getTime() < WORKER_STALE_MS
    : false;

  return {
    generatedAt: new Date(),
    calculators: {
      total: calculatorGroups.reduce((total, group) => total + group.count, 0),
      published: countKey(calculatorGroups, "PUBLISHED"),
      draft: countKey(calculatorGroups, "DRAFT"),
      archived: countKey(calculatorGroups, "ARCHIVED"),
    },
    categories: {
      calculator: countKey(categoryGroups, "CALCULATOR"),
      blog: countKey(categoryGroups, "BLOG"),
    },
    articles: {
      total: articleGroups.reduce((total, group) => total + group.count, 0),
      byStatus: articleGroups.map((group) => ({
        status: group.key,
        count: group.count,
      })),
    },
    legalParameters: {
      total: legalParameterTotal,
      pendingVersions: pendingLegalVersions,
      // Se calcula en la página con el snapshot vigente (ver `getPendingParams`).
      withoutCurrentVersion: 0,
    },
    analytics: {
      events: analyticsEvents,
      byKind: analyticsByKind.map((group) => ({
        kind: group.key,
        count: group.count,
      })),
      topCalculators,
    },
    searches: {
      total: searchTotal,
      top: topSearches,
    },
    ai: {
      jobsByStatus: aiJobGroups.map((group) => ({
        status: group.key,
        count: group.count,
      })),
      jobsLast30d: aiJobsLast30d,
      ...aiUsage,
    },
    system: {
      databaseOk: health.ok,
      latencyMs: health.latencyMs,
      workerLastHeartbeatAt,
      workerAlive,
    },
    recentAudit,
  };
}
