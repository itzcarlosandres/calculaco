import * as React from "react";

import { cn } from "@/lib/utils";

/** Área de texto multilínea con el mismo tratamiento visual que `Input`. */
function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "flex min-h-28 w-full rounded-md border border-input bg-card px-3 py-2 text-body text-foreground shadow-soft transition-[color,box-shadow,border-color] outline-none",
        "placeholder:text-muted-foreground",
        "focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50",
        "aria-invalid:border-destructive aria-invalid:ring-2 aria-invalid:ring-destructive/25",
        "disabled:cursor-not-allowed disabled:opacity-60",
        "field-sizing:content",
        className,
      )}
      {...props}
    />
  );
}

export { Textarea };
