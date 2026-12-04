"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

/**
 * Actualización automática de la cola.
 *
 * Consulta `/api/ai/jobs?status=active` cada 15 s; si hay trabajos en ejecución
 * refresca la página (Server Component) para mostrar el avance real. Es una
 * preferencia de la pestaña: no escribe nada en el servidor.
 */
const REFRESH_INTERVAL_MS = 15_000;

type JobsProbe = {
  runningCount?: number;
  activeCount?: number;
};

export function QueueAutoRefresh() {
  const router = useRouter();
  const [enabled, setEnabled] = useState(false);
  const [lastCheckAt, setLastCheckAt] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) return;

    let cancelled = false;

    const tick = async () => {
      try {
        const response = await fetch("/api/ai/jobs?status=active", {
          cache: "no-store",
          headers: { accept: "application/json" },
        });
        if (!response.ok) return;
        const data = (await response.json()) as JobsProbe;
        if (cancelled) return;
        setLastCheckAt(new Date().toISOString());
        if ((data.runningCount ?? 0) > 0) router.refresh();
      } catch {
        // La red puede fallar; el refresco manual sigue disponible.
      }
    };

    void tick();
    const intervalId = window.setInterval(() => void tick(), REFRESH_INTERVAL_MS);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [enabled, router]);

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Switch
        id="ai-auto-refresh"
        checked={enabled}
        onCheckedChange={setEnabled}
        aria-describedby="ai-auto-refresh-help"
      />
      <Label htmlFor="ai-auto-refresh" className="text-small">
        Actualizar automáticamente la cola
      </Label>
      <p id="ai-auto-refresh-help" className="text-caption text-muted-foreground">
        Consulta el estado cada 15 s y refresca la lista mientras haya trabajos
        en ejecución.
        {lastCheckAt
          ? ` Última comprobación: ${new Date(lastCheckAt).toLocaleTimeString("es-CO")}.`
          : ""}
      </p>
    </div>
  );
}
