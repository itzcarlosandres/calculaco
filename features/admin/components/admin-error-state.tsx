"use client";

import { useEffect } from "react";
import { TriangleAlert } from "lucide-react";

import { Button } from "@/components/ui/button";

/**
 * Estado de error reutilizable para los segmentos del CMS.
 *
 * `error.tsx` es siempre un Client Component y recibe `reset` para reintentar el
 * render. El mensaje nunca expone detalles internos: si el fallo persiste, se
 * debe revisar el log del servidor (la acción ya lo registra).
 */
export function AdminErrorState({
  error,
  reset,
  title = "No se pudo cargar esta sección",
}: {
  error: Error & { digest?: string };
  reset: () => void;
  title?: string;
}) {
  useEffect(() => {
    // El error real queda en el log del servidor; aquí no se muestra al usuario.
    console.error("Error en el panel administrativo", error.digest ?? error.message);
  }, [error]);

  return (
    <div
      role="alert"
      className="flex flex-col items-center gap-3 rounded-xl border border-destructive/25 bg-danger-soft px-6 py-12 text-center"
    >
      <span
        aria-hidden="true"
        className="grid size-11 place-items-center rounded-full bg-card text-destructive"
      >
        <TriangleAlert className="size-5" />
      </span>
      <div className="space-y-1">
        <p className="text-h4 font-semibold text-danger-soft-foreground">{title}</p>
        <p className="mx-auto max-w-prose text-small text-danger-soft-foreground/90">
          Ocurrió un problema al consultar los datos. Puedes reintentar; si el error
          continúa, revisa la auditoría o los registros del servidor.
        </p>
        {error.digest ? (
          <p className="text-caption text-danger-soft-foreground/80">
            Referencia: {error.digest}
          </p>
        ) : null}
      </div>
      <Button type="button" variant="outline" onClick={reset}>
        Reintentar
      </Button>
    </div>
  );
}
