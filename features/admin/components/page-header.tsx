import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * Encabezado estándar de una página del panel: título, descripción y acciones.
 * Es un Server Component (no usa hooks) y se reutiliza en todas las páginas.
 */
export type AdminPageHeaderProps = {
  title: string;
  description?: ReactNode;
  eyebrow?: string;
  actions?: ReactNode;
  className?: string;
};

export function AdminPageHeader({
  title,
  description,
  eyebrow,
  actions,
  className,
}: AdminPageHeaderProps) {
  return (
    <div
      className={cn(
        "flex flex-col gap-3 border-b border-border pb-5 sm:flex-row sm:items-end sm:justify-between",
        className,
      )}
    >
      <div className="min-w-0 space-y-1.5">
        {eyebrow ? (
          <p className="text-caption font-semibold tracking-wide text-muted-foreground uppercase">
            {eyebrow}
          </p>
        ) : null}
        <h1 className="text-balance text-h2 font-semibold text-foreground">
          {title}
        </h1>
        {description ? (
          <div className="max-w-3xl text-small text-muted-foreground">
            {description}
          </div>
        ) : null}
      </div>
      {actions ? (
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      ) : null}
    </div>
  );
}
