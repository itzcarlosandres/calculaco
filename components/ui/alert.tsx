import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import {
  CircleAlert,
  CircleCheck,
  CircleX,
  Info,
  type LucideIcon,
} from "lucide-react";

import { cn } from "@/lib/utils";

/**
 * Mensaje destacado con rol `alert` (anunciado por lectores de pantalla).
 * Los consumidores pueden sustituir el icono con la prop `icon`.
 */
const alertVariants = cva(
  "relative flex w-full items-start gap-3 rounded-lg border px-4 py-3 text-small",
  {
    variants: {
      variant: {
        default: "border-border bg-card text-card-foreground",
        info: "border-info-soft-foreground/25 bg-info-soft text-info-soft-foreground",
        success:
          "border-success-soft-foreground/25 bg-success-soft text-success-soft-foreground",
        warning:
          "border-warning-soft-foreground/30 bg-warning-soft text-warning-soft-foreground",
        destructive:
          "border-destructive/25 bg-danger-soft text-danger-soft-foreground",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

type AlertVariant = NonNullable<VariantProps<typeof alertVariants>["variant"]>;

const variantIcons: Record<AlertVariant, LucideIcon> = {
  default: Info,
  info: Info,
  success: CircleCheck,
  warning: CircleAlert,
  destructive: CircleX,
};

export type AlertProps = React.ComponentProps<"div"> &
  VariantProps<typeof alertVariants> & {
    /** Reemplaza el icono predeterminado de la variante. */
    icon?: LucideIcon;
    /** Oculta el icono (por ejemplo en alertas dentro de tablas densas). */
    hideIcon?: boolean;
  };

function Alert({
  className,
  variant = "default",
  icon,
  hideIcon = false,
  children,
  ...props
}: AlertProps) {
  const Icon = icon ?? variantIcons[variant ?? "default"];

  return (
    <div
      role="alert"
      data-slot="alert"
      data-variant={variant}
      className={cn(alertVariants({ variant }), className)}
      {...props}
    >
      {hideIcon ? null : (
        <Icon aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
      )}
      <div className="min-w-0 flex-1 space-y-1">{children}</div>
    </div>
  );
}

function AlertTitle({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-title"
      className={cn("text-small font-semibold leading-snug", className)}
      {...props}
    />
  );
}

function AlertDescription({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-description"
      className={cn("text-small leading-relaxed opacity-90", className)}
      {...props}
    />
  );
}

export { Alert, AlertTitle, AlertDescription, alertVariants };
