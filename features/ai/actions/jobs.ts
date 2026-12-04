"use server";

import { revalidatePath } from "next/cache";

import { logger } from "@/lib/logger";
import { cancelJob, retryJob } from "@/services/ai/queue";

import { AI_AUDIT_ACTIONS, auditAiEvent } from "@/features/ai/audit";
import { authorizeAi } from "@/features/ai/guard";
import { jobIdSchema } from "@/features/ai/schemas";
import type { AiActionState } from "@/features/ai/types";

/**
 * Server Actions de gestión de la cola (`ai.job.manage`).
 *
 * Cancelar no aborta una llamada HTTP en curso, pero el resultado se descarta
 * antes de guardarlo (ver `processJob`). Reintentar solo aplica a trabajos
 * fallidos o cancelados.
 */

export async function cancelJobAction(jobId: string): Promise<AiActionState> {
  const auth = await authorizeAi("ai.job.manage");
  if (!auth.ok) return { status: "error", message: auth.message };

  const parsed = jobIdSchema.safeParse(jobId);
  if (!parsed.success) {
    return { status: "error", message: "El identificador del trabajo no es válido." };
  }

  try {
    const cancelled = await cancelJob(parsed.data);
    if (!cancelled) {
      return {
        status: "warning",
        message:
          "El trabajo ya no está en cola ni en ejecución; no se pudo cancelar.",
      };
    }

    await auditAiEvent({
      actor: auth.user,
      action: AI_AUDIT_ACTIONS.jobCancelled,
      resourceType: "AIJob",
      resourceId: parsed.data,
    });

    revalidatePath("/admin/ia/cola");
    revalidatePath("/admin/ia");

    return { status: "success", message: "Trabajo cancelado.", jobId: parsed.data };
  } catch (error) {
    logger.error("No se pudo cancelar el trabajo de IA", {
      jobId: parsed.data,
      error: error instanceof Error ? error.message : String(error),
    });
    return { status: "error", message: "No se pudo cancelar el trabajo." };
  }
}

export async function retryJobAction(jobId: string): Promise<AiActionState> {
  const auth = await authorizeAi("ai.job.manage");
  if (!auth.ok) return { status: "error", message: auth.message };

  const parsed = jobIdSchema.safeParse(jobId);
  if (!parsed.success) {
    return { status: "error", message: "El identificador del trabajo no es válido." };
  }

  try {
    const result = await retryJob(parsed.data);
    if (!result.ok) {
      return {
        status: "warning",
        message:
          result.reason === "not-found"
            ? "El trabajo no existe."
            : "Solo se pueden reintentar trabajos fallidos o cancelados.",
      };
    }

    await auditAiEvent({
      actor: auth.user,
      action: AI_AUDIT_ACTIONS.jobRetried,
      resourceType: "AIJob",
      resourceId: parsed.data,
    });

    revalidatePath("/admin/ia/cola");
    revalidatePath("/admin/ia");

    return {
      status: "success",
      message: "Trabajo reencolado. El worker lo tomará en el próximo ciclo.",
      jobId: parsed.data,
    };
  } catch (error) {
    logger.error("No se pudo reintentar el trabajo de IA", {
      jobId: parsed.data,
      error: error instanceof Error ? error.message : String(error),
    });
    return { status: "error", message: "No se pudo reintentar el trabajo." };
  }
}
