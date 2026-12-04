import type { AIJobStatus } from "@prisma/client";
import { NextResponse } from "next/server";

import { isAiJobStatus } from "@/features/ai/queries";
import { getSessionUser } from "@/lib/auth/session";
import { hasPermission } from "@/lib/permissions";
import { getQueueSummary, listJobs } from "@/services/ai/queue";

/**
 * Consulta de la cola para el panel.
 *
 * `?status=active` devuelve los trabajos en cola o en ejecución; `?status=`
 * admite cualquier `AIJobStatus`. Requiere `ai.view`. El payload no contiene
 * prompts ni datos sensibles.
 */

export const dynamic = "force-dynamic";

const ALL_STATUSES: AIJobStatus[] = [
  "QUEUED",
  "RUNNING",
  "COMPLETED",
  "FAILED",
  "CANCELLED",
];

function noStoreJson(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "cache-control": "no-store" },
  });
}

export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return noStoreJson({ ok: false, error: "unauthorized" }, 401);
  if (!hasPermission(user.permissions, "ai.view")) {
    return noStoreJson({ ok: false, error: "forbidden" }, 403);
  }

  const url = new URL(request.url);
  const statusParam = url.searchParams.get("status");
  const limitParam = Number(url.searchParams.get("limit") ?? "20");
  const limit = Number.isFinite(limitParam)
    ? Math.min(Math.max(Math.trunc(limitParam), 1), 50)
    : 20;

  let statuses: AIJobStatus[] | undefined;
  let status: AIJobStatus | null = null;

  if (statusParam === "active") {
    statuses = ["QUEUED", "RUNNING"];
  } else if (statusParam) {
    if (!isAiJobStatus(statusParam)) {
      return noStoreJson(
        { ok: false, error: "invalid-status", allowed: ALL_STATUSES },
        400,
      );
    }
    status = statusParam;
  }

  try {
    const [queue, result] = await Promise.all([
      getQueueSummary(),
      listJobs({ status, statuses, limit }),
    ]);

    return noStoreJson({
      ok: true,
      queue,
      activeCount: queue.queued + queue.running,
      runningCount: queue.running,
      total: result.total,
      jobs: result.jobs.map((job) => ({
        id: job.id,
        kind: job.kind,
        status: job.status,
        topic: job.topic,
        progress: job.progress,
        attempts: job.attempts,
        maxAttempts: job.maxAttempts,
        costUsd: job.costUsd?.toString() ?? null,
        errorMessage: job.errorMessage?.slice(0, 200) ?? null,
        createdAt: job.createdAt.toISOString(),
        startedAt: job.startedAt?.toISOString() ?? null,
        finishedAt: job.finishedAt?.toISOString() ?? null,
        promptName: job.prompt?.name ?? null,
      })),
      timestamp: new Date().toISOString(),
    });
  } catch {
    return noStoreJson({ ok: false, error: "internal" }, 500);
  }
}
