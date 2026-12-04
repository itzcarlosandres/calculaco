"use server";

import type { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";

import { parseSourcesText } from "@/lib/ai/prompts";
import { getProviderSnapshot } from "@/lib/ai/settings";
import { logger } from "@/lib/logger";
import { RATE_LIMITS, rateLimit } from "@/lib/rate-limit";
import {
  buildDedupeKey,
  enqueueJob,
} from "@/services/ai/queue";
import { parseBulkTopics } from "@/services/ai/topics";

import { AI_AUDIT_ACTIONS, auditAiEvent } from "@/features/ai/audit";
import { authorizeAi } from "@/features/ai/guard";
import {
  bulkFormSchema,
  fieldErrorsFrom,
  formDataToObject,
  studioFormSchema,
  type StudioFormValues,
} from "@/features/ai/schemas";
import type { AiActionState } from "@/features/ai/types";

/**
 * Server Actions de encolado de generación con IA.
 *
 * - Permiso `ai.generate` verificado en servidor.
 * - Rate limit por usuario con `RATE_LIMITS.aiGenerate`.
 * - Deduplicación por tipo + tema mientras el trabajo siga activo.
 * - Sin API key configurada el trabajo se encola igualmente, pero la respuesta
 *   avisa que quedará en espera: nunca se simula una generación.
 */

function splitList(value: string, maxItems = 20): string[] {
  return value
    .split(/[,\n;]+/)
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, maxItems);
}

function rateLimitMessage(retryAfterMs: number): string {
  const minutes = Math.max(1, Math.ceil(retryAfterMs / 60_000));
  return `Alcanzaste el límite de solicitudes de IA. Vuelve a intentarlo en ${minutes} minuto${minutes === 1 ? "" : "s"}.`;
}

function buildStudioJobInput(
  values: StudioFormValues,
): Record<string, unknown> {
  const secondaryKeywords = splitList(values.secondaryKeywords, 20);
  const relatedCalculators = splitList(values.relatedCalculators, 20);
  const sources = parseSourcesText(values.sources);
  const targetArticleId = values.targetArticleId.trim();

  return {
    topic: values.topic,
    ...(secondaryKeywords.length > 0 ? { secondaryKeywords } : {}),
    ...(values.primaryKeyword ? { primaryKeyword: values.primaryKeyword } : {}),
    ...(values.category ? { categorySlug: values.category } : {}),
    searchIntent: values.searchIntent,
    length: values.length,
    tone: values.tone,
    audience: values.audience,
    ...(sources.length > 0 ? { sources } : {}),
    ...(relatedCalculators.length > 0 ? { relatedCalculators } : {}),
    instructions: values.instructions,
    ...(targetArticleId ? { targetArticleId } : {}),
  };
}

function toJson(value: Record<string, unknown>): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

/** Encola una generación individual desde el AI Studio. */
export async function enqueueGenerationAction(
  _previousState: AiActionState,
  formData: FormData,
): Promise<AiActionState> {
  const auth = await authorizeAi("ai.generate");
  if (!auth.ok) return { status: "error", message: auth.message };

  const limit = rateLimit(`ai:enqueue:${auth.user.id}`, RATE_LIMITS.aiGenerate);
  if (!limit.ok) {
    return { status: "error", message: rateLimitMessage(limit.retryAfterMs) };
  }

  const parsed = studioFormSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) {
    return {
      status: "error",
      message: "Revisa los datos del formulario.",
      fieldErrors: fieldErrorsFrom(parsed.error),
    };
  }

  const values = parsed.data;

  try {
    const snapshot = await getProviderSnapshot();
    const jobInput = buildStudioJobInput(values);
    const result = await enqueueJob({
      kind: values.kind,
      topic: values.topic,
      input: toJson(jobInput),
      dedupeKey: buildDedupeKey(values.kind, values.topic),
      createdById: auth.user.id,
      maxAttempts: 3,
    });

    await auditAiEvent({
      actor: auth.user,
      action: AI_AUDIT_ACTIONS.jobEnqueued,
      resourceType: "AIJob",
      resourceId: result.job.id,
      metadata: {
        kind: values.kind,
        deduplicated: result.status === "deduplicated",
        promptChars: values.instructions.length + values.topic.length,
        hasSources: parseSourcesText(values.sources).length,
      },
    });

    revalidatePath("/admin/ia");
    revalidatePath("/admin/ia/cola");

    if (result.status === "deduplicated") {
      return {
        status: "warning",
        message:
          "Ya existe un trabajo activo para este tipo y tema. Revisa la cola para seguirlo.",
        jobId: result.job.id,
      };
    }

    const providerNote = snapshot.configured
      ? "El worker lo procesará según la concurrencia y el presupuesto configurados."
      : "La IA no está configurada: el trabajo quedará en cola hasta que guardes una API key válida y habilites el proveedor.";

    return {
      status: snapshot.configured ? "success" : "warning",
      message: `Trabajo encolado. ${providerNote}`,
      jobId: result.job.id,
    };
  } catch (error) {
    logger.error("No se pudo encolar el trabajo de IA", {
      kind: values.kind,
      error: error instanceof Error ? error.message : String(error),
    });
    return {
      status: "error",
      message: "No se pudo encolar el trabajo. Inténtalo de nuevo.",
    };
  }
}

/** Encola un lote de temas (texto o CSV) con reporte de duplicados e inválidos. */
export async function enqueueBulkAction(
  _previousState: AiActionState,
  formData: FormData,
): Promise<AiActionState> {
  const auth = await authorizeAi("ai.generate");
  if (!auth.ok) return { status: "error", message: auth.message };

  const limit = rateLimit(`ai:enqueue:${auth.user.id}`, RATE_LIMITS.aiGenerate);
  if (!limit.ok) {
    return { status: "error", message: rateLimitMessage(limit.retryAfterMs) };
  }

  const parsed = bulkFormSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) {
    return {
      status: "error",
      message: "Revisa los datos del formulario.",
      fieldErrors: fieldErrorsFrom(parsed.error),
    };
  }

  const values = parsed.data;
  const parseResult = parseBulkTopics(values.topicsText);

  if (parseResult.topics.length === 0) {
    return {
      status: "error",
      message:
        "No se encontró ningún tema válido. Usa una línea por tema o un CSV con cabecera «tema».",
      counts: {
        created: 0,
        duplicated: 0,
        invalid: parseResult.invalid.length,
      },
      details: parseResult.invalid
        .slice(0, 20)
        .map((item) => `Línea ${item.line}: ${item.reason}`),
    };
  }

  let created = 0;
  let duplicated = 0;
  const jobIds: string[] = [];
  const details: string[] = [];

  for (const item of parseResult.invalid.slice(0, 20)) {
    details.push(`Línea ${item.line}: ${item.reason}`);
  }
  for (const duplicate of parseResult.duplicatesInInput.slice(0, 20)) {
    details.push(`Duplicado dentro del lote: ${duplicate}`);
  }

  try {
    const snapshot = await getProviderSnapshot();

    for (const topic of parseResult.topics) {
      const mergedCategory = topic.category ?? values.category;
      const jobInput = {
        topic: topic.topic,
        primaryKeyword: topic.primaryKeyword ?? values.primaryKeyword,
        ...(mergedCategory ? { categorySlug: mergedCategory } : {}),
        searchIntent: topic.searchIntent ?? values.searchIntent,
        tone: topic.tone ?? values.tone,
        audience: topic.audience ?? values.audience,
        instructions: topic.instructions ?? values.instructions,
      };

      try {
        const result = await enqueueJob({
          kind: values.kind,
          topic: topic.topic,
          input: toJson(jobInput),
          dedupeKey: buildDedupeKey(values.kind, topic.topic),
          createdById: auth.user.id,
          maxAttempts: 3,
        });

        if (result.status === "created") {
          created += 1;
          jobIds.push(result.job.id);
        } else {
          duplicated += 1;
          if (details.length < 30) {
            details.push(`Ya estaba activo: ${topic.topic}`);
          }
        }
      } catch (error) {
        logger.warn("No se pudo encolar un tema del lote", {
          error: error instanceof Error ? error.message : String(error),
        });
        details.push(`No se pudo encolar: ${topic.topic}`);
      }
    }

    await auditAiEvent({
      actor: auth.user,
      action: AI_AUDIT_ACTIONS.bulkEnqueued,
      resourceType: "AIJob",
      resourceId: jobIds[0] ?? null,
      metadata: {
        kind: values.kind,
        created,
        duplicated,
        invalid: parseResult.invalid.length,
        mode: parseResult.mode,
      },
    });

    revalidatePath("/admin/ia");
    revalidatePath("/admin/ia/cola");

    const providerNote = snapshot.configured
      ? ""
      : " La IA no está configurada: los trabajos esperarán en cola.";

    return {
      status: created > 0 ? (snapshot.configured ? "success" : "warning") : "warning",
      message: `Lote procesado: ${created} encolado${created === 1 ? "" : "s"}, ${duplicated} duplicado${duplicated === 1 ? "" : "s"}, ${parseResult.invalid.length} inválido${parseResult.invalid.length === 1 ? "" : "s"}.${providerNote}`,
      counts: {
        created,
        duplicated,
        invalid: parseResult.invalid.length,
      },
      jobIds,
      details: details.slice(0, 30),
    };
  } catch (error) {
    logger.error("No se pudo procesar el lote de IA", {
      kind: values.kind,
      error: error instanceof Error ? error.message : String(error),
    });
    return {
      status: "error",
      message: "No se pudo procesar el lote. Inténtalo de nuevo.",
    };
  }
}
