import { recordAuthAudit } from "@/lib/auth/audit";
import type { SessionUser } from "@/types/auth";

/**
 * Auditoría de mutaciones del módulo de IA.
 *
 * Reutiliza el patrón de `AuditLog` del resto del panel. Los metadatos nunca
 * incluyen la API key, el prompt completo ni el texto generado.
 */

export const AI_AUDIT_ACTIONS = {
  providerUpdated: "ai.provider.updated",
  providerKeyCleared: "ai.provider.key_cleared",
  connectionTested: "ai.provider.connection_tested",
  jobEnqueued: "ai.job.enqueued",
  bulkEnqueued: "ai.jobs.bulk_enqueued",
  jobCancelled: "ai.job.cancelled",
  jobRetried: "ai.job.retried",
} as const;

export type AIAuditAction =
  (typeof AI_AUDIT_ACTIONS)[keyof typeof AI_AUDIT_ACTIONS];

export async function auditAiEvent(input: {
  actor: SessionUser;
  action: AIAuditAction;
  resourceType: "AIProvider" | "AIJob";
  resourceId?: string | null;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  await recordAuthAudit({
    actorId: input.actor.id,
    actorEmail: input.actor.email,
    action: input.action,
    resourceType: input.resourceType,
    resourceId: input.resourceId ?? null,
    metadata: input.metadata,
  });
}
