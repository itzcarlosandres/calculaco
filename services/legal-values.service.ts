import {
  LEGAL_VALUE_PARAMETER_KEYS,
  LEGAL_VALUE_PAGES,
  type LegalValuePageDefinition,
} from "@/features/legal-values/parameters";
import { buildSafeRead } from "@/lib/build-safe";
import { prisma } from "@/lib/db";

/**
 * Lectura de valores legales para las páginas públicas por año.
 *
 * Solo se muestran valores con estado `VERIFIED` y valor numérico. Las versiones
 * pendientes se exponen como «pendiente de verificación» sin cifra, para no
 * presentar datos inventados ni estimados.
 */

export type LegalValueVersionView = {
  id: string;
  year: number;
  value: number | null;
  status: string;
  verified: boolean;
  validFrom: string;
  validTo: string | null;
  sourceName: string | null;
  sourceUrl: string | null;
  normativeRef: string | null;
  verifiedAt: string | null;
  changeNote: string | null;
};

export type LegalValuePageView = {
  definition: LegalValuePageDefinition;
  versions: LegalValueVersionView[];
  /** Versión vigente hoy (o la última conocida). */
  current: LegalValueVersionView | null;
  years: number[];
  updatedAt: Date;
};

function toView(version: {
  id: string;
  value: unknown;
  status: string;
  validFrom: Date;
  validTo: Date | null;
  sourceName: string | null;
  sourceUrl: string | null;
  normativeRef: string | null;
  verifiedAt: Date | null;
  changeNote: string | null;
}): LegalValueVersionView {
  const numeric = version.value === null || version.value === undefined ? null : Number(version.value);

  return {
    id: version.id,
    year: version.validFrom.getUTCFullYear(),
    value: Number.isFinite(numeric as number) ? numeric : null,
    status: version.status,
    verified: version.status === "VERIFIED" && Number.isFinite(numeric as number),
    validFrom: version.validFrom.toISOString().slice(0, 10),
    validTo: version.validTo ? version.validTo.toISOString().slice(0, 10) : null,
    sourceName: version.sourceName,
    sourceUrl: version.sourceUrl,
    normativeRef: version.normativeRef,
    verifiedAt: version.verifiedAt ? version.verifiedAt.toISOString().slice(0, 10) : null,
    changeNote: version.changeNote,
  };
}

function pickCurrent(
  versions: LegalValueVersionView[],
  today = new Date(),
): LegalValueVersionView | null {
  const iso = today.toISOString().slice(0, 10);
  return (
    versions.find(
      (version) => version.validFrom <= iso && (version.validTo === null || iso < version.validTo),
    ) ??
    versions[0] ??
    null
  );
}

async function loadPages(): Promise<LegalValuePageView[]> {
  return buildSafeRead(
    "legal-values.loadPages",
    async () => {
      const rows = await prisma.legalParameter.findMany({
    where: { key: { in: LEGAL_VALUE_PARAMETER_KEYS } },
    include: { versions: { orderBy: { validFrom: "desc" } } },
  });

  const byKey = new Map(rows.map((row) => [row.key, row]));

  return LEGAL_VALUE_PAGES.flatMap((definition) => {
    const row = byKey.get(definition.parameterKey);
    if (!row) return [];

    const versions = row.versions.map(toView);
    return [
      {
        definition,
        versions,
        current: pickCurrent(versions),
        years: [...new Set(versions.map((version) => version.year))].sort((a, b) => b - a),
        updatedAt: row.updatedAt,
      },
    ];
  }).sort((a, b) => a.definition.sortOrder - b.definition.sortOrder);
    },
    [],
  );
}

/** Listado de todos los valores documentados (cacheable con ISR en la página). */
export async function listLegalValuePages(): Promise<LegalValuePageView[]> {
  return loadPages();
}

export async function getLegalValuePage(
  slug: string,
): Promise<LegalValuePageView | null> {
  const pages = await loadPages();
  return pages.find((page) => page.definition.slug === slug) ?? null;
}

export async function getLegalValueYear(
  slug: string,
  year: number,
): Promise<{ page: LegalValuePageView; version: LegalValueVersionView } | null> {
  const page = await getLegalValuePage(slug);
  if (!page) return null;
  const version = page.versions.find((item) => item.year === year);
  if (!version) return null;
  return { page, version };
}

/** Rutas de valores legales para `sitemap.ts`. */
export async function listLegalValueRoutes(): Promise<
  Array<{ path: string; lastModified: Date; changeFrequency: "monthly" | "yearly"; priority: number }>
> {
  const pages = await loadPages();
  const routes: Array<{
    path: string;
    lastModified: Date;
    changeFrequency: "monthly" | "yearly";
    priority: number;
  }> = [
    {
      path: "/valores-legales",
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.7,
    },
  ];

  for (const page of pages) {
    routes.push({
      path: `/valores-legales/${page.definition.slug}`,
      lastModified: page.updatedAt,
      changeFrequency: "yearly",
      priority: 0.7,
    });
    for (const year of page.years) {
      routes.push({
        path: `/valores-legales/${page.definition.slug}/${year}`,
        lastModified: page.updatedAt,
        changeFrequency: "yearly",
        priority: 0.6,
      });
    }
  }

  return routes;
}

export function formatLegalValue(
  value: number | null,
  unit: LegalValuePageDefinition["unit"],
): string {
  if (value === null) return "Pendiente de verificación";

  if (unit === "currency") {
    return new Intl.NumberFormat("es-CO", {
      style: "currency",
      currency: "COP",
      maximumFractionDigits: 0,
    }).format(value);
  }
  if (unit === "percent") {
    return `${new Intl.NumberFormat("es-CO", { maximumFractionDigits: 2 }).format(value)} %`;
  }
  if (unit === "hours") {
    return `${new Intl.NumberFormat("es-CO").format(value)} horas semanales`;
  }
  return new Intl.NumberFormat("es-CO").format(value);
}
