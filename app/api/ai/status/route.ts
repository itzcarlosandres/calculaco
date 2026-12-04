import { NextResponse } from "next/server";

import { getBudgetStatus, readPricing } from "@/lib/ai/budget";
import { getProviderAdminView } from "@/lib/ai/settings";
import { getSessionUser } from "@/lib/auth/session";
import { hasPermission } from "@/lib/permissions";
import { getQueueSummary, getWorkerHeartbeat } from "@/services/ai/queue";

/**
 * Estado del módulo de IA para el panel (sin secretos).
 *
 * Devuelve proveedor enmascarado, presupuesto, cola y latido del worker.
 * Requiere sesión con permiso `ai.view`; nunca incluye la API key ni el texto
 * cifrado.
 */

export const dynamic = "force-dynamic";

function unauthorized() {
  return NextResponse.json(
    { ok: false, error: "unauthorized" },
    { status: 401, headers: { "cache-control": "no-store" } },
  );
}

function forbidden() {
  return NextResponse.json(
    { ok: false, error: "forbidden" },
    { status: 403, headers: { "cache-control": "no-store" } },
  );
}

export async function GET() {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  if (!hasPermission(user.permissions, "ai.view")) return forbidden();

  const provider = await getProviderAdminView();
  const [queue, heartbeat, pricing] = await Promise.all([
    getQueueSummary(),
    getWorkerHeartbeat(),
    readPricing(),
  ]);

  const budget = provider
    ? await getBudgetStatus({
        dailyBudgetUsd: provider.dailyBudgetUsd,
        monthlyBudgetUsd: provider.monthlyBudgetUsd,
      })
    : null;

  return NextResponse.json(
    {
      ok: true,
      provider: provider
        ? {
            key: provider.key,
            name: provider.name,
            baseUrl: provider.baseUrl,
            model: provider.model,
            isEnabled: provider.isEnabled,
            configured: provider.configured,
            issue: provider.issue,
            hasApiKey: provider.hasApiKey,
            apiKeyMasked: provider.apiKeyMasked,
            lastCheckAt: provider.lastCheckAt,
            lastCheckOk: provider.lastCheckOk,
            lastCheckMessage: provider.lastCheckMessage,
          }
        : null,
      queue,
      budget,
      pricingConfigured: Boolean(pricing),
      heartbeat,
      timestamp: new Date().toISOString(),
    },
    { status: 200, headers: { "cache-control": "no-store" } },
  );
}
