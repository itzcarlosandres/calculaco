"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button, type ButtonProps } from "@/components/ui/button";
import type { AdminActionResult } from "@/features/admin/lib/action-result";

/**
 * Botón que ejecuta una Server Action destructiva o sensible tras confirmación
 * explícita. El diálogo es controlado: permanece abierto mientras la acción se
 * ejecuta y se cierra al terminar (con `toast` de éxito o error).
 */
export type ConfirmActionProps = {
  triggerLabel: string;
  title: string;
  description: React.ReactNode;
  confirmLabel: string;
  action: () => Promise<AdminActionResult<unknown>>;
  successMessage?: string;
  variant?: ButtonProps["variant"];
  disabled?: boolean;
  disabledReason?: string;
};

export function ConfirmAction({
  triggerLabel,
  title,
  description,
  confirmLabel,
  action,
  successMessage,
  variant = "outline",
  disabled = false,
  disabledReason,
}: ConfirmActionProps) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [pending, startTransition] = React.useTransition();

  function handleConfirm(event: React.MouseEvent<HTMLButtonElement>) {
    event.preventDefault();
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
      } finally {
        setOpen(false);
      }
    });
  }

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <Button
          type="button"
          variant={variant}
          size="sm"
          disabled={disabled || pending}
          title={disabled ? disabledReason : undefined}
        >
          {pending ? "Procesando…" : triggerLabel}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Cancelar</AlertDialogCancel>
          <AlertDialogAction onClick={handleConfirm} disabled={pending}>
            {pending ? "Procesando…" : confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
