import { Prisma, type AIJob, type AIPrompt, type AIProvider as AIProviderRow, type PrismaClient } from "@prisma/client";
import { z } from "zod";

import {
  computeCostUsd,
  estimateRequestCostUsd,
  canRun,
  readPricing,
  type AIPricing,
} from "@/lib/ai/budget";
import { createDeepSeekProvider } from "@/lib/ai/deepseek";
import {
  aiJobKindLabel,
  buildJobVariables,
  buildPromptMessages,
  defaultPromptKeyForKind,
  type AISource,
} from "@/lib/ai/prompts";
import {
  friendlyAIErrorMessage,
  isAIProviderError,
  type AIChatResponse,
  type AIErrorCode,
  type AIProvider,
} from "@/lib/ai/provider";
import { buildDeepSeekConfig, getProviderSnapshot } from "@/lib/ai/settings";
import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import {
  estimateReadingTime,
  excerptFromHtml,
  extractToc,
  sanitizeContentHtml,
} from "@/lib/sanitize";
import { slugify, truncate } from "@/lib/utils";

import { completeJob } from "./queue";

/**
 * Procesa un trabajo de IA ya reclamado por el worker.
 *
 * Flujo: resolver plantilla → armar prompt → comprobar presupuesto → llamar al
 * proveedor → sanitizar la salida → guardar `Article` + `ArticleRevision` en
 * `PENDING_REVIEW` → registrar `AIUsage` y completar el trabajo.
 *
 * **Nunca publica.** Los artículos nacen (o se actualizan) como borradores.
 * Tampoco registra el prompt ni el texto generado en los logs.
 */

export type ProcessJobErrorCode =
  | AIErrorCode
  | "prompt_missing"
  | "job_cancelled"
  | "budget_exceeded"
  | "author_missing"
  | "invalid_input"
  | "empty_output"
  | "target_missing";

export type ProcessJobResult =
  | {
      ok: true;
      articleId: string;
      tokensIn: number;
      tokensOut: number;
      costUsd: number;
      latencyMs: number;
    }
  | {
      ok: false;
      code: ProcessJobErrorCode;
      message: string;
      retryable: boolean;
    };

export type ProcessJobDependencies = {
  db?: PrismaClient;
  /** Proveedor inyectado (pruebas). Si falta, se construye desde `AIProvider`. */
  provider?: AIProvider;
  /** Fila de configuración ya cargada (evita otra consulta). */
  providerRow?: AIProviderRow | null;
  /** Tarifa ya cargada; `undefined` obliga a leerla de `SiteSetting`. */
  pricing?: AIPricing | null;
  now?: () => Date;
};

const sourceSchema = z.object({
  title: z.string().trim().min(1).max(200),
  url: z.string().trim().max(500).optional(),
  publisher: z.string().trim().max(200).optional(),
  content: z.string().max(8_000).optional(),
  official: z.boolean().optional(),
});

export const aiJobInputSchema = z.object({
  topic: z.string().trim().min(1).max(300),
  title: z.string().trim().max(200).optional(),
  excerpt: z.string().trim().max(500).optional(),
  primaryKeyword: z.string().trim().max(150).optional(),
  secondaryKeywords: z
    .union([
      z.string().max(500),
      z.array(z.string().max(150)).max(20),
    ])
    .optional(),
  category: z.string().trim().max(120).optional(),
  categorySlug: z.string().trim().max(120).optional(),
  searchIntent: z.string().trim().max(120).optional(),
  length: z.string().trim().max(80).optional(),
  tone: z.string().trim().max(120).optional(),
  audience: z.string().trim().max(200).optional(),
  sources: z.array(sourceSchema).max(10).optional(),
  relatedCalculators: z
    .union([
      z.string().max(1_000),
      z.array(z.string().max(120)).max(20),
    ])
    .optional(),
  instructions: z.string().max(6_000).optional(),
  targetArticleId: z.string().trim().max(40).optional(),
});

export type AIJobInput = z.infer<typeof aiJobInputSchema>;

type PromptRow = Pick<
  AIPrompt,
  "id" | "key" | "name" | "systemPrompt" | "userTemplate" | "expectedFormat"
>;

type Tx = Prisma.TransactionClient;

class JobNoLongerRunningError extends Error {
  constructor() {
    super("El trabajo dejó de estar en ejecución.");
    this.name = "JobNoLongerRunningError";
  }
}

function decimalToNumber(
  value: number | string | { toString(): string } | null | undefined,
): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  const parsed = Number(value.toString());
  return Number.isFinite(parsed) ? parsed : null;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Convierte la respuesta del modelo en HTML apto para el editor.
 *
 * - Si el modelo devolvió HTML, se sanitiza con la lista blanca del proyecto.
 * - Si devolvió texto plano, se envuelve en párrafos escapando el HTML, para que
 *   nunca se interprete como marcado.
 */
export function toArticleHtml(raw: string): string {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return "";

  const looksLikeHtml = /<[a-z][^>]*>/i.test(trimmed);
  if (!looksLikeHtml) {
    return trimmed
      .split(/\n+/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => `<p>${escapeHtml(line)}</p>`)
      .join("\n");
  }

  return sanitizeContentHtml(trimmed).trim();
}

const TITLE_PREFIX_BY_KIND: Record<string, string> = {
  ARTICLE_IDEAS: "Ideas de artículos",
  ARTICLE_TITLES: "Títulos SEO",
  ARTICLE_OUTLINE: "Esquema de contenido",
  META_DESCRIPTION: "Metadescripción",
  EXCERPT: "Extracto",
  FAQ: "Preguntas frecuentes",
  INTERNAL_LINKS: "Enlaces internos",
  REWRITE_PARAGRAPH: "Reescritura",
  PROOFREAD: "Corrección de estilo",
  CATEGORY_DESCRIPTION: "Descripción de categoría",
  CALCULATOR_DOC: "Documentación de calculadora",
  REFRESH_DRAFT: "Actualización de borrador",
};

/** Título del borrador: explícito si lo hay, o derivado del tipo y el tema. */
export function draftTitleFor(
  kind: string,
  input: Pick<AIJobInput, "topic" | "title">,
): string {
  if (input.title?.trim()) return truncate(input.title.trim(), 180);
  if (kind === "ARTICLE_FULL") return truncate(input.topic.trim(), 180);
  const prefix = TITLE_PREFIX_BY_KIND[kind] ?? aiJobKindLabel(kind);
  return truncate(`${prefix} — ${input.topic.trim()}`, 180);
}

async function resolvePrompt(job: AIJob, db: PrismaClient): Promise<PromptRow | null> {
  if (job.promptId) {
    const byId = await db.aIPrompt.findUnique({ where: { id: job.promptId } });
    if (byId) return byId;
  }

  const key = defaultPromptKeyForKind(job.kind);
  if (key) {
    const byKey = await db.aIPrompt.findUnique({ where: { key } });
    if (byKey && byKey.isActive) return byKey;
  }

  return db.aIPrompt.findFirst({
    where: { kind: job.kind, isActive: true },
    orderBy: { version: "desc" },
  });
}

async function uniqueArticleSlug(tx: Tx, title: string): Promise<string> {
  const base = slugify(title).slice(0, 90) || "borrador-ia";
  let candidate = base;
  let suffix = 1;

  while (
    await tx.article.findFirst({ where: { slug: candidate }, select: { id: true } })
  ) {
    suffix += 1;
    candidate = `${base}-${suffix}`.slice(0, 100);
    if (suffix > 50) {
      candidate = `${base}-${Date.now().toString(36)}`.slice(0, 100);
      break;
    }
  }

  return candidate;
}

type PersistDraftInput = {
  job: AIJob;
  input: AIJobInput;
  html: string;
  model: string;
  promptKey: string;
};

/**
 * Crea o actualiza el borrador y su revisión dentro de la transacción del job.
 *
 * Si el trabajo apunta a un artículo publicado/aprobado/programado, **no se toca
 * el artículo vivo**: se crea un borrador nuevo para revisión. Actualizar el
 * contenido de un artículo publicado desde la IA sería una publicación encubierta.
 */
async function persistDraft(tx: Tx, data: PersistDraftInput): Promise<string> {
  const { job, input, html, model, promptKey } = data;
  const title = draftTitleFor(job.kind, input);
  const excerpt = (input.excerpt?.trim() || excerptFromHtml(html, 300)).slice(0, 500);
  const seoDescription = excerptFromHtml(html, 160);
  const readingTimeMin = estimateReadingTime(html);
  const toc = extractToc(html) as unknown as Prisma.InputJsonValue;

  const contentJson = {
    type: "ai-draft",
    source: "ai",
    jobId: job.id,
    kind: job.kind,
    promptKey,
    model,
    requiresHumanReview: true,
  } satisfies Prisma.InputJsonObject;

  const categorySlug = (input.categorySlug ?? input.category ?? "").trim();
  const category = categorySlug
    ? await tx.category.findUnique({ where: { slug: categorySlug }, select: { id: true } })
    : null;

  const targetId = job.targetArticleId;
  if (targetId) {
    const target = await tx.article.findUnique({ where: { id: targetId } });
    if (!target) {
      throw new JobTargetMissingError();
    }

    const editableStatuses = new Set(["DRAFT", "GENERATING", "PENDING_REVIEW"]);
    if (editableStatuses.has(target.status)) {
      const version = target.version + 1;
      await tx.article.update({
        where: { id: target.id },
        data: {
          title,
          excerpt,
          contentHtml: html,
          contentJson,
          status: "PENDING_REVIEW",
          toc,
          readingTimeMin,
          seoDescription,
          version,
        },
      });

      await tx.articleRevision.create({
        data: {
          articleId: target.id,
          version,
          title,
          excerpt,
          contentHtml: html,
          contentJson,
          status: "PENDING_REVIEW",
          changedBy: job.createdById,
          changeNote: `Borrador generado por IA (${aiJobKindLabel(job.kind)}). Requiere revisión humana.`,
        },
      });

      return target.id;
    }
    // Artículo publicado/aprobado: se crea un borrador nuevo debajo.
  }

  const slug = await uniqueArticleSlug(tx, title);
  const article = await tx.article.create({
    data: {
      slug,
      title,
      excerpt,
      contentHtml: html,
      contentJson,
      status: "PENDING_REVIEW",
      categoryId: category?.id ?? null,
      authorId: job.createdById ?? "",
      toc,
      readingTimeMin,
      seoDescription,
    },
  });

  await tx.articleRevision.create({
    data: {
      articleId: article.id,
      version: 1,
      title,
      excerpt,
      contentHtml: html,
      contentJson,
      status: "PENDING_REVIEW",
      changedBy: job.createdById,
      changeNote: `Borrador generado por IA (${aiJobKindLabel(job.kind)}). Requiere revisión humana.`,
    },
  });

  return article.id;
}

class JobTargetMissingError extends Error {
  constructor() {
    super("El artículo objetivo ya no existe.");
    this.name = "JobTargetMissingError";
  }
}

function failure(
  code: ProcessJobErrorCode,
  message: string,
  retryable: boolean,
): ProcessJobResult {
  return { ok: false, code, message, retryable };
}

/**
 * Ejecuta el trabajo completo. Devuelve un resultado discriminado; el worker
 * decide si registrar fallo o devolverlo a la cola.
 */
export async function processJob(
  job: AIJob,
  dependencies: ProcessJobDependencies = {},
): Promise<ProcessJobResult> {
  const db = dependencies.db ?? prisma;
  const now = dependencies.now?.() ?? new Date();

  if (job.status !== "RUNNING") {
    return failure(
      "job_cancelled",
      "El trabajo ya no está en ejecución.",
      false,
    );
  }

  if (!job.createdById) {
    return failure(
      "author_missing",
      "El trabajo no tiene un usuario creador; no se puede asignar autor al borrador.",
      false,
    );
  }

  const parsedInput = aiJobInputSchema.safeParse(job.input);
  if (!parsedInput.success) {
    return failure(
      "invalid_input",
      "Los parámetros del trabajo no son válidos.",
      false,
    );
  }
  const input = parsedInput.data;

  const prompt = await resolvePrompt(job, db);
  if (!prompt) {
    return failure(
      "prompt_missing",
      "No hay una plantilla de prompt activa para este tipo de trabajo.",
      false,
    );
  }

  let provider = dependencies.provider;
  let providerRow = dependencies.providerRow ?? null;

  if (!provider) {
    const snapshot = await getProviderSnapshot(db);
    if (!snapshot.configured || !snapshot.row || !snapshot.apiKey) {
      return failure(
        "not_configured",
        "La IA no está configurada: falta la API key o el proveedor está deshabilitado.",
        true,
      );
    }
    providerRow = snapshot.row;
    provider = createDeepSeekProvider(
      buildDeepSeekConfig(snapshot.row, snapshot.apiKey),
    );
  }

  const pricing =
    dependencies.pricing === undefined
      ? await readPricing(db)
      : dependencies.pricing;

  const maxTokens = providerRow?.maxTokens ?? 2048;
  const temperature = decimalToNumber(providerRow?.temperature) ?? undefined;

  const sources = (input.sources ?? []) as AISource[];
  const messages = buildPromptMessages({
    prompt: {
      systemPrompt: prompt.systemPrompt,
      userTemplate: prompt.userTemplate,
      expectedFormat: prompt.expectedFormat,
    },
    variables: buildJobVariables(input),
    sources,
  });

  const promptChars = messages.reduce(
    (total, message) => total + message.content.length,
    0,
  );
  const estimatedCost = estimateRequestCostUsd(
    { promptChars, maxCompletionTokens: maxTokens },
    pricing,
  );
  const budget = await canRun(estimatedCost, {
    db,
    now,
    dailyBudgetUsd: decimalToNumber(providerRow?.dailyBudgetUsd),
    monthlyBudgetUsd: decimalToNumber(providerRow?.monthlyBudgetUsd),
  });

  if (!budget.allowed) {
    return failure("budget_exceeded", budget.message, true);
  }

  let response: AIChatResponse;
  try {
    response = await provider.chat({
      messages,
      maxTokens,
      ...(temperature === undefined ? {} : { temperature }),
    });
  } catch (error) {
    if (isAIProviderError(error)) {
      return failure(error.code, friendlyAIErrorMessage(error), error.retryable);
    }
    logger.error("Error inesperado llamando al proveedor de IA", {
      jobId: job.id,
      kind: job.kind,
      error: error instanceof Error ? error.message : String(error),
    });
    return failure(
      "server_error",
      "Ocurrió un error inesperado al llamar al proveedor de IA.",
      true,
    );
  }

  const html = toArticleHtml(response.content);
  if (!html) {
    return failure(
      "empty_output",
      "El modelo devolvió contenido vacío después de sanitizarlo.",
      false,
    );
  }

  const fresh = await db.aIJob.findUnique({
    where: { id: job.id },
    select: { status: true },
  });
  if (!fresh || fresh.status !== "RUNNING") {
    return failure(
      "job_cancelled",
      "El trabajo fue cancelado durante la generación; el resultado se descarta.",
      false,
    );
  }

  const tokensIn = Math.max(0, response.usage.promptTokens);
  const tokensOut = Math.max(0, response.usage.completionTokens);
  const costUsd = computeCostUsd(
    { promptTokens: tokensIn, completionTokens: tokensOut },
    pricing,
  );

  let articleId: string;
  try {
    articleId = await db.$transaction(async (tx) => {
      const id = await persistDraft(tx, {
        job,
        input,
        html,
        model: response.model,
        promptKey: prompt.key,
      });

      const completion = await completeJob(
        job.id,
        {
          articleId: id,
          tokensIn,
          tokensOut,
          costUsd,
          latencyMs: response.latencyMs,
          providerKey: "deepseek",
          model: response.model,
        },
        tx,
      );

      if (!completion.updated) throw new JobNoLongerRunningError();
      return id;
    });
  } catch (error) {
    if (error instanceof JobNoLongerRunningError) {
      return failure(
        "job_cancelled",
        "El trabajo fue cancelado mientras se guardaba el resultado.",
        false,
      );
    }
    if (error instanceof JobTargetMissingError) {
      return failure("target_missing", error.message, false);
    }
    throw error;
  }

  logger.info("Trabajo de IA procesado", {
    jobId: job.id,
    kind: job.kind,
    articleId,
    latencyMs: response.latencyMs,
    usageIn: tokensIn,
    usageOut: tokensOut,
    costUsd,
  });

  return {
    ok: true,
    articleId,
    tokensIn,
    tokensOut,
    costUsd,
    latencyMs: response.latencyMs,
  };
}
