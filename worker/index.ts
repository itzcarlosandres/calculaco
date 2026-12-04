import "dotenv/config";

import type { AIJob } from "@prisma/client";

import { canRun } from "@/lib/ai/budget";
import { getProviderSnapshot } from "@/lib/ai/settings";
import { disconnectPrisma, prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import { processJob } from "@/services/ai/process-job";
import {
  claimNextJob,
  failJob,
  releaseJob,
  WORKER_HEARTBEAT_KEY,
} from "@/services/ai/queue";

/**
 * Worker de IA (proceso independiente, `pnpm worker`).
 *
 * - Consume la cola `AIJob` con `FOR UPDATE SKIP LOCKED` y concurrencia
 *   limitada (`AI_WORKER_CONCURRENCY`, por defecto 1).
 * - Escribe el latido `worker.lastHeartbeatAt` en `SiteSetting` cada 30 s para
 *   `/api/health`.
 * - Si el proveedor no está configurado **duerme** y no consume la cola: los
 *   trabajos no se marcan como fallidos.
 * - Comprueba el presupuesto antes de cada llamada.
 * - Apagado limpio con SIGINT/SIGTERM: deja de reclamar y espera los trabajos
 *   en curso.
 * - Logs estructurados; nunca registra prompts, contenido ni API keys.
 */

const log = logger.child({ scope: "ai-worker" });

function readIntEnv(
  name: string,
  fallback: number,
  min: number,
  max: number,
): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(Math.max(Math.trunc(parsed), min), max);
}

function decimalToNumber(
  value: number | string | { toString(): string } | null | undefined,
): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  const parsed = Number(value.toString());
  return Number.isFinite(parsed) ? parsed : null;
}

const CONCURRENCY = readIntEnv("AI_WORKER_CONCURRENCY", 1, 1, 8);
const POLL_INTERVAL_MS = readIntEnv("AI_WORKER_POLL_INTERVAL_MS", 2_000, 250, 60_000);
const HEARTBEAT_INTERVAL_MS = readIntEnv(
  "AI_WORKER_HEARTBEAT_INTERVAL_MS",
  30_000,
  5_000,
  300_000,
);
const IDLE_INTERVAL_MS = readIntEnv(
  "AI_WORKER_IDLE_INTERVAL_MS",
  15_000,
  2_000,
  300_000,
);
const SHUTDOWN_TIMEOUT_MS = readIntEnv(
  "AI_WORKER_SHUTDOWN_TIMEOUT_MS",
  30_000,
  1_000,
  120_000,
);
const CONFIG_CACHE_MS = 10_000;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

let stopping = false;
let lastHeartbeatAt = 0;
let lastConfiguredState: boolean | null = null;
const activeJobs = new Map<string, Promise<void>>();

type ProviderSnapshot = Awaited<ReturnType<typeof getProviderSnapshot>>;
let snapshotCache: { at: number; value: ProviderSnapshot } | null = null;

async function currentSnapshot(): Promise<ProviderSnapshot> {
  if (snapshotCache && Date.now() - snapshotCache.at < CONFIG_CACHE_MS) {
    return snapshotCache.value;
  }
  const value = await getProviderSnapshot();
  snapshotCache = { at: Date.now(), value };
  return value;
}

/** Latido para `/api/health`; se limita para no escribir en cada iteración. */
async function writeHeartbeat(force = false): Promise<void> {
  if (!force && Date.now() - lastHeartbeatAt < HEARTBEAT_INTERVAL_MS) return;
  lastHeartbeatAt = Date.now();

  try {
    await prisma.siteSetting.upsert({
      where: { key: WORKER_HEARTBEAT_KEY },
      create: {
        key: WORKER_HEARTBEAT_KEY,
        value: new Date().toISOString(),
        description: "Último latido del worker de IA (ISO 8601).",
      },
      update: { value: new Date().toISOString() },
    });
  } catch (error) {
    log.warn("No se pudo escribir el latido del worker", {
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

async function executeJob(job: AIJob): Promise<void> {
  const startedAt = Date.now();
  log.info("Trabajo reclamado", {
    jobId: job.id,
    kind: job.kind,
    attempt: job.attempts,
    maxAttempts: job.maxAttempts,
  });

  try {
    const result = await processJob(job, { db: prisma });

    if (result.ok) {
      log.info("Trabajo completado", {
        jobId: job.id,
        kind: job.kind,
        articleId: result.articleId,
        latencyMs: result.latencyMs,
        usageIn: result.tokensIn,
        usageOut: result.tokensOut,
        costUsd: result.costUsd,
        totalMs: Date.now() - startedAt,
      });
      snapshotCache = null; // el gasto cambió: refrescar presupuesto luego
      return;
    }

    if (result.code === "job_cancelled") {
      log.info("Trabajo cancelado; resultado descartado", { jobId: job.id });
      return;
    }

    if (result.code === "not_configured" || result.code === "budget_exceeded") {
      const released = await releaseJob(job.id, result.message);
      log.warn("Trabajo devuelto a la cola sin penalizar el intento", {
        jobId: job.id,
        code: result.code,
        released,
      });
      return;
    }

    const failed = await failJob(job.id, {
      code: result.code,
      message: result.message,
      retryable: result.retryable,
      providerKey: "deepseek",
      model: "",
    });

    if (failed.retried) {
      log.warn("Trabajo fallido; se reintentará con backoff", {
        jobId: job.id,
        code: result.code,
        attempt: job.attempts,
        maxAttempts: job.maxAttempts,
      });
    } else {
      log.error("Trabajo fallido definitivamente", {
        jobId: job.id,
        code: result.code,
        attempt: job.attempts,
        maxAttempts: job.maxAttempts,
      });
    }
  } catch (error) {
    log.error("Error inesperado procesando un trabajo de IA", {
      jobId: job.id,
      kind: job.kind,
      error: error instanceof Error ? error.message : String(error),
    });

    try {
      await failJob(job.id, {
        code: "server_error",
        message: "Error interno del worker al procesar el trabajo.",
        retryable: true,
        providerKey: "deepseek",
        model: "",
      });
    } catch (failError) {
      log.error("No se pudo registrar el fallo del trabajo", {
        jobId: job.id,
        error: failError instanceof Error ? failError.message : String(failError),
      });
    }
  }
}

/** Intenta llenar los espacios de concurrencia con trabajos elegibles. */
async function fillSlots(): Promise<void> {
  const snapshot = await currentSnapshot();

  if (!snapshot.configured) {
    if (lastConfiguredState !== false) {
      log.warn("IA no configurada: el worker espera sin consumir la cola", {
        issue: snapshot.issue,
      });
      lastConfiguredState = false;
    }
    await sleep(IDLE_INTERVAL_MS);
    return;
  }

  if (lastConfiguredState !== true) {
    log.info("IA configurada: worker activo", {
      model: snapshot.row?.model ?? null,
    });
    lastConfiguredState = true;
  }

  if (activeJobs.size >= CONCURRENCY) return;

  const budget = await canRun(0, {
    db: prisma,
    dailyBudgetUsd: decimalToNumber(snapshot.row?.dailyBudgetUsd),
    monthlyBudgetUsd: decimalToNumber(snapshot.row?.monthlyBudgetUsd),
  });

  if (!budget.allowed) {
    log.warn("Presupuesto de IA agotado; se pausa el consumo", {
      reason: budget.reason,
      message: budget.message,
    });
    await sleep(IDLE_INTERVAL_MS);
    return;
  }

  while (!stopping && activeJobs.size < CONCURRENCY) {
    const claimed = await claimNextJob(prisma);
    if (!claimed) break;

    const task: Promise<void> = executeJob(claimed).finally(() => {
      activeJobs.delete(claimed.id);
    });
    activeJobs.set(claimed.id, task);
  }
}

async function shutdown(): Promise<void> {
  log.info("Apagando worker de IA", { activeJobs: activeJobs.size });

  if (activeJobs.size > 0) {
    const pending = Promise.allSettled([...activeJobs.values()]);
    const timeout = sleep(SHUTDOWN_TIMEOUT_MS);
    await Promise.race([pending, timeout]);
  }

  await writeHeartbeat(true);
  await disconnectPrisma().catch((error: unknown) => {
    log.warn("No se pudo cerrar la conexión a PostgreSQL", {
      error: error instanceof Error ? error.message : String(error),
    });
  });

  log.info("Worker de IA detenido");
}

async function run(): Promise<void> {
  log.info("Worker de IA iniciado", {
    pid: process.pid,
    concurrency: CONCURRENCY,
    pollIntervalMs: POLL_INTERVAL_MS,
    heartbeatIntervalMs: HEARTBEAT_INTERVAL_MS,
  });

  await writeHeartbeat(true);

  while (!stopping) {
    try {
      await writeHeartbeat();
      await fillSlots();
      if (!stopping) await sleep(POLL_INTERVAL_MS);
    } catch (error) {
      log.error("Error en el bucle del worker; se reintenta", {
        error: error instanceof Error ? error.message : String(error),
      });
      await sleep(Math.max(POLL_INTERVAL_MS, 5_000));
    }
  }

  await shutdown();
}

function requestShutdown(signal: string): void {
  if (stopping) return;
  stopping = true;
  log.info("Señal recibida; apagado limpio", { signal });

  const forceTimer = setTimeout(() => {
    log.error("Apagado forzado: quedaron trabajos activos", {
      activeJobs: activeJobs.size,
    });
    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS + 5_000);
  forceTimer.unref();
}

process.on("SIGINT", () => requestShutdown("SIGINT"));
process.on("SIGTERM", () => requestShutdown("SIGTERM"));

run().catch((error: unknown) => {
  log.error("El worker de IA terminó de forma inesperada", {
    error: error instanceof Error ? error.message : String(error),
  });
  process.exitCode = 1;
});
