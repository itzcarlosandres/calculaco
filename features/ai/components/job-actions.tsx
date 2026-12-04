"use client";

import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";

import {
  cancelJobAction,
  retryJobAction,
} from "@/features/ai/actions/jobs";
import type { AiActionState } from "@/features/ai/types";

/**
 * Botones de cancelar/reintentar de la cola. Solo se muestran las acciones
 * válidas para el estado actual y el resultado se anuncia con `role="status"`.
 */
export function JobActions({
  jobId,
  status,
}: {
  jobId: string;
  status: string;
}) {
  const [pending, startTransition] = useTransition();
  const [state, setState] = useState<AiActionState | null>(null);

  const canCancel = status === "QUEUED" || status === "RUNNING";
  const canRetry = status === "FAILED" || status === "CANCELLED";

  if (!canCancel && !canRetry) return null;

  function run(action: (id: string) => Promise<AiActionState>) {
    startTransition(async () => {
      const result = await action(jobId);
      setState(result);
    });
  }

  return (
    <div className="flex min-w-48 flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {canCancel ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={pending}
            onClick={() => run(cancelJobAction)}
          >
            {pending ? "Cancelando…" : "Cancelar"}
          </Button>
        ) : null}
        {canRetry ? (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={pending}
            onClick={() => run(retryJobAction)}
          >
            {pending ? "Reencolando…" : "Reintentar"}
          </Button>
        ) : null}
      </div>
      {state && state.message ? (
        <p
          role="status"
          aria-live="polite"
          className={
            state.status === "error"
              ? "text-caption font-medium text-destructive"
              : "text-caption text-muted-foreground"
          }
        >
          {state.message}
        </p>
      ) : null}
    </div>
  );
}
