"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { Button, type ButtonProps } from "@/components/ui/button";
import type { AdminActionResult } from "@/features/admin/lib/action-result";

/**
 * Botón que ejecuta una Server Action no destructiva (por ejemplo "forzar cierre
 * de sesiones" o "crear respaldo") y refleja el resultado con `toast`.
 */
export type AsyncActionButtonProps = {
  action: () => Promise<AdminActionResult<unknown>>;
  label: string;
  pendingLabel?: string;
  successMessage?: string;
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
  disabled?: boolean;
  disabledReason?: string;
  className?: string;
};

export function AsyncActionButton({
  action,
  label,
  pendingLabel = "Procesando…",
  successMessage,
  variant = "outline",
  size = "sm",
  disabled = false,
  disabledReason,
  className,
}: AsyncActionButtonProps) {
  const router = useRouter();
  const [pending, startTransition] = React.useTransition();

  function handleClick() {
    startTransition(async () => {
      try {
        const result = await action();
        if (result.ok) {
          toast.success(successMessage ?? result.message);
          router.refresh();
        } else {
          toast.error(result.message);
        }
      } catch {
        toast.error("No fue posible completar la operación. Inténtalo de nuevo.");
      }
    });
  }

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      className={className}
      onClick={handleClick}
      disabled={disabled || pending}
      title={disabled ? disabledReason : undefined}
    >
      {pending ? pendingLabel : label}
    </Button>
  );
}
