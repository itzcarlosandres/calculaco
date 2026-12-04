import "./test-env";

import type { AIJob, AIProvider as AIProviderRow } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AIProvider } from "@/lib/ai/provider";
import { AIProviderError } from "@/lib/ai/provider";

/**
 * Pruebas del flujo completo de `processJob` con proveedor falso y cliente
 * Prisma simulado. No se llama a la red ni se requiere PostgreSQL.
 */

const mock = vi.hoisted(() => {
  const state: {
    job: unknown;
    prompt: unknown;
    targetArticle: unknown;
    articleCreate: Record<string, unknown> | null;
    articleUpdate: Record<string, unknown> | null;
    jobUpdate: Record<string, unknown> | null;
    revisions: unknown[];
    usage: unknown[];
    dayCost: string | null;
  } = {
    job: null,
    prompt: null,
    targetArticle: null,
    articleCreate: null,
    articleUpdate: null,
    jobUpdate: null,
    revisions: [],
    usage: [],
    dayCost: null,
  };

  const delegates = {
    aIJob: {
      findUnique: async () => state.job,
      update: async (args: { data: Record<string, unknown> }) => {
        state.jobUpdate = args.data;
        return { ...(state.job as Record<string, unknown>), ...args.data };
      },
      updateMany: async (args: { data?: Record<string, unknown> }) => {
        if (args.data) state.jobUpdate = args.data;
        return { count: 1 };
      },
      create: async (args: { data: Record<string, unknown> }) => ({
        id: "job-created",
        ...args.data,
      }),
      count: async () => 0,
      groupBy: async () => [],
      findMany: async () => [],
    },
    aIUsage: {
      aggregate: async () => ({
        _sum: {
          costUsd:
            state.dayCost === null ? null : { toString: () => state.dayCost },
        },
      }),
      create: async (args: { data: Record<string, unknown> }) => {
        state.usage.push(args.data);
        return { id: `usage-${state.usage.length}`, ...args.data };
      },
    },
    aIPrompt: {
      findUnique: async () => state.prompt,
      findFirst: async () => state.prompt,
    },
    article: {
      findFirst: async () => null,
      findUnique: async () => state.targetArticle,
      create: async (args: { data: Record<string, unknown> }) => {
        state.articleCreate = args.data;
        return { id: "article-1", ...args.data };
      },
      update: async (args: { data: Record<string, unknown> }) => {
        state.articleUpdate = args.data;
        return { id: "article-old", ...args.data };
      },
    },
    articleRevision: {
      create: async (args: { data: Record<string, unknown> }) => {
        state.revisions.push(args.data);
        return { id: `revision-${state.revisions.length}`, ...args.data };
      },
    },
    category: {
      findUnique: async () => null,
    },
    siteSetting: {
      findUnique: async () => null,
      upsert: async () => ({}),
    },
  };

  const prisma = {
    ...delegates,
    $transaction: async (callback: (tx: typeof delegates) => Promise<unknown>) =>
      callback(delegates),
    $queryRaw: async () => [],
  };

  return { state, prisma };
});

vi.mock("@/lib/db", () => ({
  prisma: mock.prisma,
  disconnectPrisma: async () => {},
}));

import { processJob } from "@/services/ai/process-job";

function makeJob(overrides: Partial<AIJob> = {}): AIJob {
  return {
    id: "job-1",
    kind: "ARTICLE_FULL",
    status: "RUNNING",
    dedupeKey: "article_full:cesantias",
    promptId: "prompt-1",
    topic: "Cesantías",
    input: {
      topic: "Cesantías",
      primaryKeyword: "cesantías",
      categorySlug: "laboral",
    } as AIJob["input"],
    priority: 0,
    attempts: 1,
    maxAttempts: 3,
    progress: 0,
    tokensIn: 0,
    tokensOut: 0,
    costUsd: null,
    errorMessage: null,
    targetArticleId: null,
    resultArticleId: null,
    createdById: "user-1",
    startedAt: new Date("2026-12-04T12:00:00.000Z"),
    finishedAt: null,
    cancelledAt: null,
    createdAt: new Date("2026-12-04T12:00:00.000Z"),
    updatedAt: new Date("2026-12-04T12:00:00.000Z"),
    ...overrides,
  };
}

function makePrompt() {
  return {
    id: "prompt-1",
    key: "article-full",
    name: "Artículo completo",
    kind: "ARTICLE_FULL",
    description: "Borrador completo",
    systemPrompt: "Eres un editor.",
    userTemplate: "Tema: {{topic}}",
    expectedFormat: "HTML",
    isActive: true,
    version: 1,
    createdById: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

function makeProviderRow(overrides: Partial<AIProviderRow> = {}): AIProviderRow {
  return {
    id: "provider-1",
    key: "deepseek",
    name: "DeepSeek",
    baseUrl: "https://api.deepseek.com",
    model: "deepseek-chat",
    apiKeyEncrypted: null,
    apiKeyLast4: null,
    temperature: null,
    maxTokens: 2048,
    timeoutMs: 60_000,
    maxRetries: 2,
    isEnabled: true,
    dailyBudgetUsd: null,
    monthlyBudgetUsd: null,
    lastCheckAt: null,
    lastCheckOk: null,
    lastCheckMessage: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

function makeProvider(content: string) {
  const chat = vi.fn(async () => ({
    content,
    model: "deepseek-chat",
    usage: { promptTokens: 100, completionTokens: 50, totalTokens: 150 },
    latencyMs: 42,
    finishReason: "stop",
  }));

  const provider: AIProvider = {
    key: "deepseek",
    model: "deepseek-chat",
    chat,
  };

  return { provider, chat };
}

const PRICING = { inputPer1MUsd: 1, outputPer1MUsd: 2 };

beforeEach(() => {
  mock.state.job = makeJob();
  mock.state.prompt = makePrompt();
  mock.state.targetArticle = null;
  mock.state.articleCreate = null;
  mock.state.articleUpdate = null;
  mock.state.jobUpdate = null;
  mock.state.revisions = [];
  mock.state.usage = [];
  mock.state.dayCost = null;
  vi.clearAllMocks();
});

describe("processJob", () => {
  it("genera un borrador PENDING_REVIEW con revisión, uso y trabajo completado", async () => {
    const { provider } = makeProvider(
      "<h2>Sección</h2><p>Texto</p><script>alert(1)</script>",
    );

    const result = await processJob(mock.state.job as AIJob, {
      provider,
      providerRow: makeProviderRow(),
      pricing: PRICING,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error(result.message);
    expect(result.articleId).toBe("article-1");
    expect(result.tokensIn).toBe(100);
    expect(result.tokensOut).toBe(50);
    expect(result.costUsd).toBeCloseTo(0.0002, 6);

    const article = mock.state.articleCreate;
    expect(article).not.toBeNull();
    expect(article).toMatchObject({
      status: "PENDING_REVIEW",
      authorId: "user-1",
      title: "Cesantías",
    });
    const html = String(article?.contentHtml ?? "");
    expect(html).toContain("<h2>Sección</h2>");
    expect(html).toContain("<p>Texto</p>");
    expect(html).not.toContain("<script>");

    expect(mock.state.revisions).toHaveLength(1);
    expect(mock.state.revisions[0]).toMatchObject({
      articleId: "article-1",
      version: 1,
      status: "PENDING_REVIEW",
      changedBy: "user-1",
    });

    expect(mock.state.jobUpdate).toMatchObject({
      status: "COMPLETED",
      progress: 100,
      resultArticleId: "article-1",
      dedupeKey: null,
      tokensIn: 100,
      tokensOut: 50,
    });

    expect(mock.state.usage).toHaveLength(1);
    expect(mock.state.usage[0]).toMatchObject({
      jobId: "job-1",
      providerKey: "deepseek",
      model: "deepseek-chat",
      success: true,
      tokensIn: 100,
      tokensOut: 50,
    });
  });

  it("convierte texto plano en párrafos escapados", async () => {
    const { provider } = makeProvider("Hola & mundo\nSegunda línea");

    const result = await processJob(mock.state.job as AIJob, {
      provider,
      providerRow: makeProviderRow(),
      pricing: null,
    });

    expect(result.ok).toBe(true);
    expect(mock.state.articleCreate?.contentHtml).toBe(
      "<p>Hola &amp; mundo</p>\n<p>Segunda línea</p>",
    );
    expect(result.ok && result.costUsd).toBe(0);
  });

  it("propaga el error del proveedor sin crear artículo ni usage", async () => {
    const { provider } = makeProvider("");
    const chat = vi.fn(async () => {
      throw new AIProviderError("unauthorized", "API key inválida", {
        status: 401,
        retryable: false,
      });
    });
    const failingProvider: AIProvider = {
      key: provider.key,
      model: provider.model,
      chat,
    };

    const result = await processJob(mock.state.job as AIJob, {
      provider: failingProvider,
      providerRow: makeProviderRow(),
      pricing: PRICING,
    });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe("unauthorized");
    expect(result.retryable).toBe(false);
    expect(mock.state.articleCreate).toBeNull();
    expect(mock.state.usage).toHaveLength(0);
    expect(mock.state.jobUpdate).toBeNull();
  });

  it("no procesa un trabajo cancelado ni llama al proveedor", async () => {
    mock.state.job = makeJob({ status: "CANCELLED" });
    const { provider, chat } = makeProvider("<p>No debería usarse</p>");

    const result = await processJob(mock.state.job as AIJob, {
      provider,
      providerRow: makeProviderRow(),
      pricing: PRICING,
    });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe("job_cancelled");
    expect(chat).not.toHaveBeenCalled();
  });

  it("se bloquea por presupuesto antes de llamar al proveedor", async () => {
    mock.state.dayCost = "5";
    const { provider, chat } = makeProvider("<p>No</p>");

    const result = await processJob(mock.state.job as AIJob, {
      provider,
      providerRow: makeProviderRow({
        dailyBudgetUsd: 1 as unknown as AIProviderRow["dailyBudgetUsd"],
      }),
      pricing: PRICING,
    });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe("budget_exceeded");
    expect(result.retryable).toBe(true);
    expect(chat).not.toHaveBeenCalled();
    expect(mock.state.articleCreate).toBeNull();
  });

  it("falla si el trabajo no tiene autor", async () => {
    mock.state.job = makeJob({ createdById: null });
    const { provider, chat } = makeProvider("<p>No</p>");

    const result = await processJob(mock.state.job as AIJob, {
      provider,
      providerRow: makeProviderRow(),
      pricing: PRICING,
    });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe("author_missing");
    expect(chat).not.toHaveBeenCalled();
  });

  it("falla si no hay plantilla de prompt", async () => {
    mock.state.prompt = null;
    const { provider, chat } = makeProvider("<p>No</p>");

    const result = await processJob(mock.state.job as AIJob, {
      provider,
      providerRow: makeProviderRow(),
      pricing: PRICING,
    });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe("prompt_missing");
    expect(chat).not.toHaveBeenCalled();
  });

  it("no modifica un artículo publicado: crea un borrador nuevo", async () => {
    mock.state.job = makeJob({
      kind: "REFRESH_DRAFT",
      targetArticleId: "article-old",
    });
    mock.state.targetArticle = {
      id: "article-old",
      status: "PUBLISHED",
      version: 4,
      title: "Viejo",
      slug: "viejo",
    };
    const { provider } = makeProvider("<p>Actualización</p>");

    const result = await processJob(mock.state.job as AIJob, {
      provider,
      providerRow: makeProviderRow(),
      pricing: PRICING,
    });

    expect(result.ok).toBe(true);
    expect(mock.state.articleUpdate).toBeNull();
    expect(mock.state.articleCreate).not.toBeNull();
    expect(mock.state.articleCreate).toMatchObject({
      status: "PENDING_REVIEW",
      title: "Actualización de borrador — Cesantías",
    });
  });
});
