import {
  Prisma,
  type AIJob,
  type AIJobKind,
  type AIJobStatus,
  type PrismaClient,
} from "@prisma/client";

import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import { slugify } from "@/lib/utils";

/**
 * Cola persistente de trabajos de IA (`AIJob`).
 *
 * - `enqueueJob` deduplica por `dedupeKey` mientras el trabajo siga activo. Al
 *   completar, fallar definitivamente o cancelar se libera la clave para poder
 *   volver a encolar el mismo tema.
 * - `claimNextJob` usa `FOR UPDATE SKIP LOCKED`: varios workers pueden reclamar
 *   sin pisarse. El backoff se aplica en SQL con `attempts` + `updatedAt`, sin
 *   añadir columnas al esquema.
 * - Los trabajos nunca publican contenido: `processJob` crea borradores.
 */

/** Modelos necesarios para operar la cola (facilita dobles en pruebas). */
export type AiQueueModels = Pick<PrismaClient, "aIJob" | "aIUsage">;

/** Cliente con SQL crudo y transacciones. */
export type AiQueueDb = AiQueueModels &
  Pick<PrismaClient, "$queryRaw" | "$transaction">;

export type AiHeartbeatDb = Pick<PrismaClient, "siteSetting">;

export type AiJobWithPrompt = Prisma.AIJobGetPayload<{
  include: { prompt: { select: { key: true; name: true } } };
}>;

export type EnqueueJobInput = {
  kind: AIJobKind;
  input: Prisma.InputJsonValue;
  topic?: string | null;
  promptId?: string | null;
  dedupeKey?: string | null;
  priority?: number;
  maxAttempts?: number;
  createdById?: string | null;
  targetArticleId?: string | null;
};

export type EnqueueJobResult = {
  status: "created" | "deduplicated";
  job: AIJob;
};

export type JobCompletion = {
  articleId: string;
  tokensIn: number;
  tokensOut: number;
  costUsd: number;
  latencyMs: number;
  providerKey?: string;
  model?: string;
};

export type JobFailure = {
  code: string;
  message: string;
  retryable: boolean;
  providerKey?: string;
  model?: string;
};

export type FailJobResult = {
  retried: boolean;
  job: AIJob | null;
};

export type RetryJobResult =
  | { ok: true; job: AIJob }
  | { ok: false; reason: "not-found" | "not-retryable"; job?: AIJob | null };

export const WORKER_HEARTBEAT_KEY = "worker.lastHeartbeatAt";
export const WORKER_STALE_MS = 5 * 60 * 1000;

const MAX_ERROR_MESSAGE_CHARS = 500;
const MAX_TOPIC_CHARS = 300;
const MAX_ATTEMPTS_LIMIT = 10;
const BACKOFF_BASE_SECONDS = 5;

function clampInt(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(Math.max(Math.trunc(value), min), max);
}

function truncate(value: string, maxChars: number): string {
  const text = (value ?? "").replace(/\s+/g, " ").trim();
  if (text.length <= maxChars) return text;
  return `${text.slice(0, Math.max(0, maxChars - 1)).trimEnd()}…`;
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

/**
 * Clave de deduplicación por tipo de trabajo y tema. Es estable y legible (útil
 * en la cola) y no contiene datos sensibles.
 */
export function buildDedupeKey(kind: string, topic: string | null | undefined): string | null {
  const normalized = (topic ?? "").trim();
  if (!normalized) return null;
  const slug = slugify(normalized).slice(0, 80) || "sin-tema";
  return `${kind.toLowerCase()}:${slug}`;
}

/**
 * Encola un trabajo. Si ya existe uno activo con la misma `dedupeKey`, devuelve
 * el existente sin duplicar. Si la fila que retiene la clave está en estado
 * terminal (dato legado), libera la clave y crea el trabajo.
 */
export async function enqueueJob(
  input: EnqueueJobInput,
  db: AiQueueModels = prisma,
): Promise<EnqueueJobResult> {
  const dedupeKey = input.dedupeKey?.trim() || null;
  const baseData = {
    kind: input.kind,
    input: input.input,
    topic: input.topic?.trim().slice(0, MAX_TOPIC_CHARS) || null,
    promptId: input.promptId ?? null,
    dedupeKey,
    priority: clampInt(input.priority ?? 0, -100, 100, 0),
    maxAttempts: clampInt(input.maxAttempts ?? 3, 1, MAX_ATTEMPTS_LIMIT, 3),
    createdById: input.createdById ?? null,
    targetArticleId: input.targetArticleId ?? null,
  } satisfies Prisma.AIJobUncheckedCreateInput;

  try {
    const job = await db.aIJob.create({ data: baseData });
    return { status: "created", job };
  } catch (error) {
    if (!dedupeKey || !isUniqueConstraintError(error)) throw error;

    const existing = await db.aIJob.findUnique({ where: { dedupeKey } });
    if (!existing) throw error;

    if (existing.status === "QUEUED" || existing.status === "RUNNING") {
      return { status: "deduplicated", job: existing };
    }

    // Fila terminal que conserva la clave (no debería ocurrir): liberar y crear.
    await db.aIJob.update({
      where: { id: existing.id },
      data: { dedupeKey: null },
    });
    const job = await db.aIJob.create({ data: baseData });
    return { status: "created", job };
  }
}

/**
 * Reclama el siguiente trabajo elegible de forma atómica.
 *
 * El filtro de `updatedAt` implementa el backoff sin columnas extra: un trabajo
 * que falló hace poco no se reintenta hasta que pasa `5 s * 2^(attempts-1)`.
 */
export async function claimNextJob(
  db: AiQueueDb = prisma,
): Promise<AIJob | null> {
  const rows = await db.$queryRaw<AIJob[]>`
    WITH candidate AS (
      SELECT "id"
      FROM "AIJob"
      WHERE "status" = 'QUEUED'
        AND "attempts" < "maxAttempts"
        AND (
          "attempts" = 0
          OR "updatedAt" <= NOW() - make_interval(secs => POWER(2, "attempts" - 1) * ${BACKOFF_BASE_SECONDS})
        )
      ORDER BY "priority" DESC, "createdAt" ASC
      FOR UPDATE SKIP LOCKED
      LIMIT 1
    )
    UPDATE "AIJob" AS job
    SET "status" = 'RUNNING',
        "attempts" = job."attempts" + 1,
        "startedAt" = NOW(),
        "updatedAt" = NOW(),
        "errorMessage" = NULL
    FROM candidate
    WHERE job."id" = candidate."id"
    RETURNING job.*
  `;

  return rows[0] ?? null;
}

/**
 * Devuelve un trabajo a la cola sin penalizar el intento. Se usa cuando el
 * proveedor no está configurado o el presupuesto está agotado: el trabajo no es
 * un fallo, simplemente no puede ejecutarse todavía.
 */
export async function releaseJob(
  jobId: string,
  reason: string,
  db: AiQueueModels = prisma,
): Promise<boolean> {
  const result = await db.aIJob.updateMany({
    where: { id: jobId, status: "RUNNING" },
    data: {
      status: "QUEUED",
      attempts: { decrement: 1 },
      progress: 0,
      startedAt: null,
      errorMessage: truncate(`En espera: ${reason}`, MAX_ERROR_MESSAGE_CHARS),
    },
  });
  return result.count > 0;
}

/**
 * Marca un trabajo como completado y registra el consumo (`AIUsage`).
 *
 * La actualización es condicional (`status = RUNNING`): si el trabajo fue
 * cancelado mientras se generaba, no se sobreescribe la cancelación.
 */
export async function completeJob(
  jobId: string,
  completion: JobCompletion,
  db: AiQueueModels = prisma,
): Promise<{ updated: boolean; job: AIJob | null }> {
  const result = await db.aIJob.updateMany({
    where: { id: jobId, status: "RUNNING" },
    data: {
      status: "COMPLETED",
      progress: 100,
      finishedAt: new Date(),
      tokensIn: Math.max(0, Math.trunc(completion.tokensIn)),
      tokensOut: Math.max(0, Math.trunc(completion.tokensOut)),
      costUsd: Math.max(0, completion.costUsd),
      resultArticleId: completion.articleId,
      errorMessage: null,
      dedupeKey: null,
    },
  });

  const job = await db.aIJob.findUnique({ where: { id: jobId } });
  if (result.count === 0) return { updated: false, job };
  if (!job) return { updated: false, job: null };

  await db.aIUsage.create({
    data: {
      jobId: job.id,
      providerKey: completion.providerKey ?? "deepseek",
      model: completion.model ?? "",
      kind: job.kind,
      tokensIn: Math.max(0, Math.trunc(completion.tokensIn)),
      tokensOut: Math.max(0, Math.trunc(completion.tokensOut)),
      costUsd: Math.max(0, completion.costUsd),
      latencyMs: Math.max(0, Math.trunc(completion.latencyMs)),
      success: true,
    },
  });

  return { updated: true, job };
}

/**
 * Registra un fallo. Si es transitorio y quedan intentos, devuelve el trabajo a
 * la cola (el backoff lo aplica `claimNextJob`); si no, lo marca `FAILED`.
 */
export async function failJob(
  jobId: string,
  failure: JobFailure,
  db: AiQueueDb = prisma,
): Promise<FailJobResult> {
  return db.$transaction(async (tx) => {
    const job = await tx.aIJob.findUnique({ where: { id: jobId } });
    if (!job) return { retried: false, job: null };
    if (job.status !== "RUNNING") return { retried: false, job };

    const retried = failure.retryable && job.attempts < job.maxAttempts;
    const errorMessage = truncate(failure.message, MAX_ERROR_MESSAGE_CHARS);

    const result = await tx.aIJob.updateMany({
      where: { id: job.id, status: "RUNNING" },
      data: retried
        ? {
            status: "QUEUED",
            errorMessage,
            progress: 0,
            startedAt: null,
            finishedAt: null,
          }
        : {
            status: "FAILED",
            errorMessage,
            finishedAt: new Date(),
            dedupeKey: null,
          },
    });

    // Si otro proceso lo canceló mientras tanto, no se sobreescribe el estado.
    if (result.count === 0) {
      return { retried: false, job: await tx.aIJob.findUnique({ where: { id: job.id } }) };
    }

    const updated = await tx.aIJob.findUnique({ where: { id: job.id } });
    if (!updated) return { retried: false, job: null };

    await tx.aIUsage.create({
      data: {
        jobId: job.id,
        providerKey: failure.providerKey ?? "deepseek",
        model: failure.model ?? "",
        kind: job.kind,
        tokensIn: 0,
        tokensOut: 0,
        costUsd: 0,
        latencyMs: 0,
        success: false,
        errorCode: failure.code,
      },
    });

    return { retried, job: updated };
  });
}

/** Cancela un trabajo en cola o en ejecución. Devuelve `true` si cambió. */
export async function cancelJob(
  jobId: string,
  db: AiQueueModels = prisma,
): Promise<boolean> {
  const now = new Date();
  const result = await db.aIJob.updateMany({
    where: { id: jobId, status: { in: ["QUEUED", "RUNNING"] } },
    data: {
      status: "CANCELLED",
      cancelledAt: now,
      finishedAt: now,
      dedupeKey: null,
    },
  });
  return result.count > 0;
}

/** Reintenta un trabajo fallido o cancelado desde cero. */
export async function retryJob(
  jobId: string,
  db: AiQueueModels = prisma,
): Promise<RetryJobResult> {
  const job = await db.aIJob.findUnique({ where: { id: jobId } });
  if (!job) return { ok: false, reason: "not-found" };

  if (job.status !== "FAILED" && job.status !== "CANCELLED") {
    return { ok: false, reason: "not-retryable", job };
  }

  const result = await db.aIJob.updateMany({
    where: { id: job.id, status: { in: ["FAILED", "CANCELLED"] } },
    data: {
      status: "QUEUED",
      attempts: 0,
      progress: 0,
      errorMessage: null,
      startedAt: null,
      finishedAt: null,
      cancelledAt: null,
      dedupeKey: null,
    },
  });

  if (result.count === 0) {
    return {
      ok: false,
      reason: "not-retryable",
      job: await db.aIJob.findUnique({ where: { id: job.id } }),
    };
  }

  const updated = await db.aIJob.findUnique({ where: { id: job.id } });
  if (!updated) return { ok: false, reason: "not-found" };

  return { ok: true, job: updated };
}

export async function getJob(
  jobId: string,
  db: AiQueueModels = prisma,
): Promise<AiJobWithPrompt | null> {
  return db.aIJob.findUnique({
    where: { id: jobId },
    include: { prompt: { select: { key: true, name: true } } },
  });
}

export type ListJobsOptions = {
  status?: AIJobStatus | null;
  /** Varios estados a la vez (p. ej. `QUEUED` + `RUNNING`). */
  statuses?: AIJobStatus[];
  kind?: AIJobKind | null;
  limit?: number;
  offset?: number;
};

export type ListJobsResult = {
  jobs: AiJobWithPrompt[];
  total: number;
  limit: number;
  offset: number;
};

export async function listJobs(
  options: ListJobsOptions = {},
  db: AiQueueModels = prisma,
): Promise<ListJobsResult> {
  const limit = clampInt(options.limit ?? 25, 1, 100, 25);
  const offset = Math.max(0, Math.trunc(options.offset ?? 0));
  const where: Prisma.AIJobWhereInput = {
    ...(options.status ? { status: options.status } : {}),
    ...(options.statuses && options.statuses.length > 0
      ? { status: { in: options.statuses } }
      : {}),
    ...(options.kind ? { kind: options.kind } : {}),
  };

  const [jobs, total] = await Promise.all([
    db.aIJob.findMany({
      where,
      include: { prompt: { select: { key: true, name: true } } },
      orderBy: { createdAt: "desc" },
      take: limit,
      skip: offset,
    }),
    db.aIJob.count({ where }),
  ]);

  return { jobs, total, limit, offset };
}

export type QueueSummary = {
  queued: number;
  running: number;
  completed: number;
  failed: number;
  cancelled: number;
  total: number;
};

export async function getQueueSummary(
  db: AiQueueModels = prisma,
): Promise<QueueSummary> {
  const grouped = await db.aIJob.groupBy({
    by: ["status"],
    _count: { _all: true },
  });

  const summary: QueueSummary = {
    queued: 0,
    running: 0,
    completed: 0,
    failed: 0,
    cancelled: 0,
    total: 0,
  };

  for (const row of grouped) {
    const count = row._count._all;
    summary.total += count;
    switch (row.status) {
      case "QUEUED":
        summary.queued = count;
        break;
      case "RUNNING":
        summary.running = count;
        break;
      case "COMPLETED":
        summary.completed = count;
        break;
      case "FAILED":
        summary.failed = count;
        break;
      case "CANCELLED":
        summary.cancelled = count;
        break;
    }
  }

  return summary;
}

export type WorkerHeartbeat = {
  at: string | null;
  ageMs: number | null;
  alive: boolean;
};

/** Último latido del worker (`SiteSetting.worker.lastHeartbeatAt`). */
export async function getWorkerHeartbeat(
  db: AiHeartbeatDb = prisma,
): Promise<WorkerHeartbeat> {
  try {
    const row = await db.siteSetting.findUnique({
      where: { key: WORKER_HEARTBEAT_KEY },
    });
    const raw = row?.value;
    const iso = typeof raw === "string" ? raw : null;
    if (!iso) return { at: null, ageMs: null, alive: false };

    const at = new Date(iso);
    if (Number.isNaN(at.getTime())) return { at: null, ageMs: null, alive: false };

    const ageMs = Date.now() - at.getTime();
    return {
      at: at.toISOString(),
      ageMs,
      alive: ageMs >= 0 && ageMs < WORKER_STALE_MS,
    };
  } catch (error) {
    logger.warn("No se pudo leer el latido del worker de IA", {
      error: error instanceof Error ? error.message : String(error),
    });
    return { at: null, ageMs: null, alive: false };
  }
}
