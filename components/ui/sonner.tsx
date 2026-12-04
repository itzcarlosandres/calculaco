"use client";

import { useTheme } from "next-themes";
import { Toaster as Sonner, type ToasterProps } from "sonner";

/**
 * Toaster de la aplicación (sonner) integrado con `next-themes`, de modo que
 * las notificaciones respetan el tema activo. Se monta una sola vez en el
 * layout raíz.
 *
 * Uso en cualquier componente cliente:
 * ```ts
 * import { toast } from "sonner";
 * toast.success("Cálculo copiado");
 * ```
 */
function Toaster(props: ToasterProps) {
  const { resolvedTheme } = useTheme();
  const theme: ToasterProps["theme"] =
    resolvedTheme === "dark" ? "dark" : "light";

  return (
    <Sonner
      theme={theme}
      position="top-center"
      closeButton
      className="toaster group"
      toastOptions={{
        classNames: {
          toast:
            "group toast group-[.toaster]:border-border group-[.toaster]:bg-popover group-[.toaster]:text-popover-foreground group-[.toaster]:shadow-overlay",
          description: "group-[.toast]:text-muted-foreground",
          actionButton:
            "group-[.toast]:bg-primary group-[.toast]:text-primary-foreground",
          cancelButton:
            "group-[.toast]:bg-muted group-[.toast]:text-muted-foreground",
          closeButton:
            "group-[.toast]:border-border group-[.toast]:bg-popover group-[.toast]:text-foreground",
          success: "group-[.toast]:border-success-soft-foreground/40",
          error: "group-[.toast]:border-destructive/40",
          warning: "group-[.toast]:border-warning-soft-foreground/40",
          info: "group-[.toast]:border-info-soft-foreground/40",
        },
      }}
      {...props}
    />
  );
}

export { Toaster };
