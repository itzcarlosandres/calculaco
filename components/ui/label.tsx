"use client";

import * as React from "react";
import * as LabelPrimitive from "@radix-ui/react-label";

import { cn } from "@/lib/utils";

/**
 * Etiqueta accesible asociada a un control mediante `htmlFor`.
 * Deshabilita la selección de texto y refleja el estado `disabled` del control.
 */
function Label({
  className,
  ...props
}: React.ComponentProps<typeof LabelPrimitive.Root>) {
  return (
    <LabelPrimitive.Root
      data-slot="label"
      className={cn(
        "flex select-none items-center gap-2 text-small font-medium leading-none text-foreground",
        "group-data-[disabled=true]:pointer-events-none group-data-[disabled=true]:opacity-60",
        "peer-disabled:cursor-not-allowed peer-disabled:opacity-60",
        className,
      )}
      {...props}
    />
  );
}

export { Label };
