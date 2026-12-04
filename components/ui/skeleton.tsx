import * as React from "react";

import { cn } from "@/lib/utils";

/**
 * Marcador de carga. Tiene dimensiones propias para reservar espacio y evitar
 * CLS; usa `aria-hidden` porque comunica estado solo de forma visual.
 */
function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      aria-hidden="true"
      className={cn("animate-pulse rounded-md bg-muted", className)}
      {...props}
    />
  );
}

export { Skeleton };
