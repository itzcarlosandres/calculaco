import * as React from "react";

import { cn } from "@/lib/utils";

/**
 * Campo de texto de una línea. Altura de 44 px y tipografía de 16 px para
 * evitar el zoom automático de iOS; anillo de foco y estado inválido visibles.
 */
function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "flex h-11 w-full min-w-0 rounded-md border border-input bg-card px-3 py-2 text-body text-foreground shadow-soft transition-[color,box-shadow,border-color] outline-none",
        "file:inline-flex file:h-8 file:border-0 file:bg-transparent file:text-small file:font-medium file:text-foreground",
        "placeholder:text-muted-foreground",
        "focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50",
        "aria-invalid:border-destructive aria-invalid:ring-2 aria-invalid:ring-destructive/25",
        "disabled:cursor-not-allowed disabled:opacity-60",
        className,
      )}
      {...props}
    />
  );
}

export { Input };
