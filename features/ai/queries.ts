import type { AIJobStatus } from "@prisma/client";

import {
  getBudgetStatus,
  readPricing,
  type AIPricing,
  type BudgetDecision,
} from "@/lib/ai/budget";
import {
  getProviderAdminView,
  type AIProviderAdminView,
} from "@/lib/ai/settings";
import { prisma } from "@/lib/db";
import {
  getQueueSummary,
  getWorkerHeartbeat,
  listJobs,
  type AiJobWithPrompt,
  type QueueSummary,
  type WorkerHeartbeat,
} from "@/services/ai/queue";

/**
 * Consultas de solo lectura para las páginas del panel de IA.
 *
 * Se ejecutan en Server Components; nunca se importan desde un componente
 * cliente (arrastrarían Prisma al bundle).
 */

export type BudgetView = BudgetDecision & {
  dayStart: string;
  monthStart: string;
};

export type AiDashboardData = {
  provider: AIProviderAdminView | null;
  budget: BudgetView | null;
  pricing: AIPricing | null;
  queue: QueueSummary;
  heartbeat: WorkerHeartbeat;
};

const AI_JOB_STATUSES = [
  "QUEUED",
  "RUNNING",
  "COMPLETED",
  "FAILED",
  "CANCELLED",
] as const;

export function isAiJobStatus(value: string | undefined | null): value is AIJobStatus {
  return (AI_JOB_STATUSES as readonly string[]).includes(value ?? "");
}

export async function getAiDashboardData(): Promise<AiDashboardData> {
  const provider = await getProviderAdminView(prisma);

  const [pricing, queue, heartbeat] = await Promise.all([
    readPricing(prisma),
    getQueueSummary(prisma),
    getWorkerHeartbeat(prisma),
  ]);

  const budget = provider
    ? await getBudgetStatus({
        dailyBudgetUsd: provider.dailyBudgetUsd,
        monthlyBudgetUsd: provider.monthlyBudgetUsd,
      })
    : null;

  return { provider, budget, pricing, queue, heartbeat };
}

export type AiProviderConfigPageData = {
  provider: AIProviderAdminView | null;
  budget: BudgetView | null;
  pricing: AIPricing | null;
  heartbeat: WorkerHeartbeat;
};

export async function getAiProviderConfigPageData(): Promise<AiProviderConfigPageData> {
  const provider = await getProviderAdminView(prisma);

  const [pricing, heartbeat] = await Promise.all([
    readPricing(prisma),
    getWorkerHeartbeat(prisma),
  ]);

  const budget = provider
    ? await getBudgetStatus({
        dailyBudgetUsd: provider.dailyBudgetUsd,
        monthlyBudgetUsd: provider.monthlyBudgetUsd,
      })
    : null;

  return { provider, budget, pricing, heartbeat };
}

export type AiPromptOption = {
  id: string;
  key: string;
  name: string;
  kind: string | null;
  description: string | null;
  expectedFormat: string | null;
};

export type AiCategoryOption = {
  slug: string;
  name: string;
};

export type AiCalculatorOption = {
  slug: string;
  name: string;
};

export type AiStudioPageData = {
  prompts: AiPromptOption[];
  categories: AiCategoryOption[];
  calculators: AiCalculatorOption[];
  provider: AIProviderAdminView | null;
};

export async function getAiStudioPageData(): Promise<AiStudioPageData> {
  const [prompts, categories, calculators, provider] = await Promise.all([
    prisma.aIPrompt.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: {
        id: true,
        key: true,
        name: true,
        kind: true,
        description: true,
        expectedFormat: true,
      },
    }),
    prisma.category.findMany({
      where: { isActive: true },
      orderBy: { order: "asc" },
      select: { slug: true, name: true },
    }),
    prisma.calculator.findMany({
      where: { status: "PUBLISHED", deletedAt: null },
      orderBy: { name: "asc" },
      take: 300,
      select: { slug: true, name: true },
    }),
    getProviderAdminView(prisma),
  ]);

  return {
    prompts: prompts.map((prompt) => ({
      ...prompt,
      kind: prompt.kind ?? null,
    })),
    categories,
    calculators,
    provider,
  };
}

export type AiBulkPageData = {
  categories: AiCategoryOption[];
  provider: AIProviderAdminView | null;
};

export async function getAiBulkPageData(): Promise<AiBulkPageData> {
  const [categories, provider] = await Promise.all([
    prisma.category.findMany({
      where: { isActive: true },
      orderBy: { order: "asc" },
      select: { slug: true, name: true },
    }),
    getProviderAdminView(prisma),
  ]);

  return { categories, provider };
}

export type AiQueuePageData = {
  jobs: AiJobWithPrompt[];
  total: number;
  page: number;
  pageSize: number;
  status: AIJobStatus | null;
  summary: QueueSummary;
};

export async function getAiQueuePageData(options: {
  status?: string | null;
  page?: number;
}): Promise<AiQueuePageData> {
  const page = Math.max(1, Math.trunc(options.page ?? 1));
  const pageSize = 20;
  const status = isAiJobStatus(options.status) ? options.status : null;

  const [result, summary] = await Promise.all([
    listJobs({
      status,
      limit: pageSize,
      offset: (page - 1) * pageSize,
    }),
    getQueueSummary(prisma),
  ]);

  return {
    jobs: result.jobs,
    total: result.total,
    page,
    pageSize,
    status,
    summary,
  };
}
