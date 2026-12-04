import { prisma } from "@/lib/db";

/**
 * Consultas del panel para Crecimiento: SEO, publicidad y analíticas.
 * Solo lectura; las mutaciones viven en `actions.ts`.
 */

export type AdminSeoSetting = {
  id: string;
  scope: string;
  title: string | null;
  description: string | null;
  canonicalUrl: string | null;
  ogImage: string | null;
  noindex: boolean;
  priority: number | null;
  changeFrequency: string | null;
  updatedAt: Date;
};

export async function listSeoSettings(): Promise<AdminSeoSetting[]> {
  const rows = await prisma.sEOSetting.findMany({ orderBy: { scope: "asc" } });
  return rows.map((row) => ({
    id: row.id,
    scope: row.scope,
    title: row.title,
    description: row.description,
    canonicalUrl: row.canonicalUrl,
    ogImage: row.ogImage,
    noindex: row.noindex,
    priority: row.priority === null ? null : Number(row.priority),
    changeFrequency: row.changeFrequency,
    updatedAt: row.updatedAt,
  }));
}

export type AdminAdPlacement = {
  id: string;
  key: string;
  name: string;
  position: string;
  format: string;
  publisherId: string | null;
  adSlotId: string | null;
  isActive: boolean;
  showOnHome: boolean;
  showOnCalculators: boolean;
  showOnArticles: boolean;
  updatedAt: Date;
};

export async function listAdPlacements(): Promise<AdminAdPlacement[]> {
  const rows = await prisma.adPlacement.findMany({ orderBy: { key: "asc" } });
  return rows.map((row) => ({
    id: row.id,
    key: row.key,
    name: row.name,
    position: row.position,
    format: row.format,
    publisherId: row.publisherId,
    adSlotId: row.adSlotId,
    isActive: row.isActive,
    showOnHome: row.showOnHome,
    showOnCalculators: row.showOnCalculators,
    showOnArticles: row.showOnArticles,
    updatedAt: row.updatedAt,
  }));
}

export type AdsGlobalConfig = {
  enabled: boolean;
  publisherId: string;
  adsTxtConfigured: boolean;
  consentMode: string;
};

export async function getAdsGlobalConfig(): Promise<AdsGlobalConfig> {
  const rows = await prisma.siteSetting.findMany({
    where: {
      key: { in: ["ads.enabled", "ads.publisherId", "ads.adsTxtContent", "consent.mode"] },
    },
  });

  const byKey = new Map(rows.map((row) => [row.key, row.value]));
  const adsTxt = byKey.get("ads.adsTxtContent");

  return {
    enabled: byKey.get("ads.enabled") === true,
    publisherId:
      typeof byKey.get("ads.publisherId") === "string"
        ? (byKey.get("ads.publisherId") as string)
        : "",
    adsTxtConfigured:
      Array.isArray(adsTxt) ? adsTxt.length > 0 : Boolean(adsTxt),
    consentMode:
      typeof byKey.get("consent.mode") === "string"
        ? (byKey.get("consent.mode") as string)
        : "opt-in",
  };
}

export type AnalyticsOverview = {
  totalEvents: number;
  eventsLast7Days: number;
  byKind: Array<{ kind: string; count: number }>;
  topCalculators: Array<{ slug: string; name: string | null; count: number }>;
  topSearches: Array<{ query: string; count: number; lastAt: Date }>;
  blockedRuns: number;
  totalRuns: number;
};

export async function getAnalyticsOverview(): Promise<AnalyticsOverview> {
  const since7 = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  const [totalEvents, eventsLast7Days, byKindRaw, topCalculatorsRaw, searchesRaw, runsRaw] =
    await Promise.all([
      prisma.analyticsEvent.count(),
      prisma.analyticsEvent.count({ where: { createdAt: { gte: since7 } } }),
      prisma.analyticsEvent.groupBy({
        by: ["kind"],
        _count: { _all: true },
        orderBy: { _count: { kind: "desc" } },
        take: 10,
      }),
      prisma.analyticsEvent.groupBy({
        by: ["calculatorSlug"],
        where: { calculatorSlug: { not: null } },
        _count: { _all: true },
        orderBy: { _count: { calculatorSlug: "desc" } },
        take: 10,
      }),
      prisma.searchLog.groupBy({
        by: ["normalized"],
        _count: { _all: true },
        _max: { createdAt: true },
        orderBy: { _count: { normalized: "desc" } },
        take: 10,
      }),
      prisma.analyticsEvent.groupBy({
        by: ["kind"],
        where: { kind: { in: ["calculator_run", "calculator_blocked"] } },
        _count: { _all: true },
      }),
    ]);

  const slugs = topCalculatorsRaw
    .map((row) => row.calculatorSlug)
    .filter((slug): slug is string => Boolean(slug));

  const calculators = slugs.length
    ? await prisma.calculator.findMany({
        where: { slug: { in: slugs } },
        select: { slug: true, name: true },
      })
    : [];
  const nameBySlug = new Map(calculators.map((row) => [row.slug, row.name]));

  const runs = runsRaw.find((row) => row.kind === "calculator_run")?._count._all ?? 0;
  const blocked =
    runsRaw.find((row) => row.kind === "calculator_blocked")?._count._all ?? 0;

  return {
    totalEvents,
    eventsLast7Days,
    byKind: byKindRaw.map((row) => ({
      kind: row.kind,
      count: row._count._all,
    })),
    topCalculators: topCalculatorsRaw
      .filter((row) => row.calculatorSlug !== null)
      .map((row) => ({
        slug: row.calculatorSlug as string,
        name: nameBySlug.get(row.calculatorSlug as string) ?? null,
        count: row._count._all,
      })),
    topSearches: searchesRaw.map((row) => ({
      query: row.normalized,
      count: row._count._all,
      lastAt: row._max.createdAt ?? new Date(0),
    })),
    blockedRuns: blocked,
    totalRuns: runs,
  };
}
