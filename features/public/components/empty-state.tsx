import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * Estado vacío honesto: se usa cuando la base de datos no tiene contenido que
 * mostrar (por ejemplo, un listado sin artículos publicados). Nunca se rellena
 * con datos ficticios.
 */
export function EmptyState({
  title,
  description,
  children,
  className,
}: {
  title: string;
  description: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-xl border border-border bg-card p-6 text-center sm:p-10",
        className,
      )}
    >
      <h2 className="text-h3 font-semibold text-foreground">{title}</h2>
      <div className="mx-auto mt-2 max-w-prose text-body text-muted-foreground">
        {description}
      </div>
      {children ? (
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          {children}
        </div>
      ) : null}
    </div>
  );
}
