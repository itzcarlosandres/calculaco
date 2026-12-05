import {
  isTrmStale,
  parseTrmPayload,
  TRM_DATASET_PAGE,
  trmQueryUrl,
  TRM_MAX_AGE_HOURS_DEFAULT,
} from "@/lib/indicators/trm-core";
import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";

/**
 * Refresco automático de la TRM.
 *
 * - Si el valor guardado tiene menos de `TRM_MAX_AGE_HOURS` horas, no se consulta
 *   la red (la página es ISR: como mucho se revisa una vez por revalidación).
 * - Si está vencido, se consulta la Superintendencia y se actualiza el indicador
 *   junto con su fuente y fecha de verificación. Si la consulta falla, se
 *   conserva el último valor bueno (nunca se borra ni se estima).
 * - Un candado en memoria evita consultas simultáneas dentro del mismo proceso.
 */

const REQUEST_TIMEOUT_MS = 5000;
const TRM_KEY = "trm";

let inFlight: Promise<RefreshResult> | null = null;

export type RefreshResult = {
  status: "updated" | "fresh" | "failed" | "skipped";
  value?: number;
  validFrom?: string;
  message?: string;
  checkedAt: string;
};

function maxAgeHours(): number {
  const raw = Number(process.env.TRM_MAX_AGE_HOURS);
  return Number.isFinite(raw) && raw > 0 ? raw : TRM_MAX_AGE_HOURS_DEFAULT;
}

async function readLatestTrm() {
  const indicator = await prisma.economicIndicator.findUnique({
    where: { key: TRM_KEY },
    select: { id: true },
  });
  if (!indicator) return { indicatorId: null, latest: null };

  const latest = await prisma.economicIndicatorValue.findFirst({
    where: { indicatorId: indicator.id },
    orderBy: { validFrom: "desc" },
    select: { id: true, value: true, validFrom: true, verifiedAt: true, createdAt: true },
  });

  return { indicatorId: indicator.id, latest };
}

async function fetchTrmQuote() {
  const response = await fetch(trmQueryUrl(), {
    headers: { "user-agent": "CalculaCO/1.0 (trm-auto)" },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`La fuente de la TRM respondió HTTP ${response.status}`);
  }

  const quote = parseTrmPayload(await response.json());
  if (!quote) throw new Error("La fuente de la TRM no devolvió un valor válido");
  return quote;
}

async function writeTrm(
  indicatorId: string,
  quote: { value: number; validFrom: string },
  previousValue: number | null,
  previousValidFrom: Date | null,
): Promise<void> {
  const validFromDate = new Date(`${quote.validFrom}T00:00:00.000Z`);
  const verifiedAt = new Date();

  await prisma.$transaction(async (tx) => {
    await tx.economicIndicatorValue.upsert({
      where: {
        indicatorId_validFrom: { indicatorId, validFrom: validFromDate },
      },
      create: {
        indicatorId,
        value: quote.value,
        periodLabel: `Vigente desde ${quote.validFrom}`,
        validFrom: validFromDate,
        sourceUrl: TRM_DATASET_PAGE,
        verifiedAt,
      },
      update: {
        value: quote.value,
        periodLabel: `Vigente desde ${quote.validFrom}`,
        sourceUrl: TRM_DATASET_PAGE,
        verifiedAt,
      },
    });

    await tx.auditLog.create({
      data: {
        actorEmail: "job@calculaco.local",
        action: "system.indicators.trm.refresh",
        resourceType: "EconomicIndicator",
        resourceId: TRM_KEY,
        before:
          previousValue === null
            ? undefined
            : { value: previousValue, validFrom: previousValidFrom?.toISOString().slice(0, 10) },
        after: { value: quote.value, validFrom: quote.validFrom, source: TRM_DATASET_PAGE },
      },
    });
  });
}

async function refresh(): Promise<RefreshResult> {
  const checkedAt = new Date().toISOString();
  const { indicatorId, latest } = await readLatestTrm();

  if (!indicatorId) {
    return { status: "skipped", message: "Indicador TRM no sembrado", checkedAt };
  }

  const stale = isTrmStale({
    verifiedAt: latest?.verifiedAt ?? latest?.createdAt ?? null,
    maxAgeHours: maxAgeHours(),
  });

  if (!stale && latest) {
    return {
      status: "fresh",
      value: Number(latest.value),
      validFrom: latest.validFrom.toISOString().slice(0, 10),
      checkedAt,
    };
  }

  try {
    const quote = await fetchTrmQuote();
    await writeTrm(
      indicatorId,
      quote,
      latest ? Number(latest.value) : null,
      latest?.validFrom ?? null,
    );

    logger.info("TRM actualizada automáticamente desde la fuente oficial", {
      value: quote.value,
      validFrom: quote.validFrom,
    });

    return { status: "updated", value: quote.value, validFrom: quote.validFrom, checkedAt };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    logger.warn("No se pudo actualizar la TRM; se conserva el último valor verificado", {
      error: message,
    });

    return {
      status: latest ? "fresh" : "failed",
      value: latest ? Number(latest.value) : undefined,
      validFrom: latest?.validFrom.toISOString().slice(0, 10),
      message,
      checkedAt,
    };
  }
}

/** Refresca la TRM si el dato guardado superó su ventana de vigencia. */
export async function refreshTrmIfStale(): Promise<RefreshResult> {
  if (!inFlight) {
    inFlight = refresh().finally(() => {
      inFlight = null;
    });
  }
  return inFlight;
}

/** Fuerza una consulta a la fuente (usado por el endpoint de cron). */
export async function forceRefreshTrm(): Promise<RefreshResult> {
  const checkedAt = new Date().toISOString();
  const { indicatorId, latest } = await readLatestTrm();

  if (!indicatorId) {
    return { status: "skipped", message: "Indicador TRM no sembrado", checkedAt };
  }

  try {
    const quote = await fetchTrmQuote();
    await writeTrm(
      indicatorId,
      quote,
      latest ? Number(latest.value) : null,
      latest?.validFrom ?? null,
    );
    return { status: "updated", value: quote.value, validFrom: quote.validFrom, checkedAt };
  } catch (error) {
    return {
      status: "failed",
      value: latest ? Number(latest.value) : undefined,
      message: error instanceof Error ? error.message : String(error),
      checkedAt,
    };
  }
}
