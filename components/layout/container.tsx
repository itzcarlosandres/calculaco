import * as React from "react";

import { cn } from "@/lib/utils";

/**
 * Contenedor de página del design system.
 *
 * - `size="default"` (80 rem): home, listados, tablas y paneles.
 * - `size="narrow"` (48 rem): artículos, guías y formularios de lectura.
 */
export type ContainerProps = React.ComponentProps<"div"> & {
  size?: "default" | "narrow";
};

function Container({ className, size = "default", ...props }: ContainerProps) {
  return (
    <div
      data-slot="container"
      className={cn(
        size === "narrow" ? "container-narrow" : "container-page",
        className,
      )}
      {...props}
    />
  );
}

export { Container };
