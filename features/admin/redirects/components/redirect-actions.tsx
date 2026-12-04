"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import { toast } from "sonner";
import { Power, Trash2 } from "lucide-react";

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
import { Button } from "@/components/ui/button";
import {
  deleteRedirectAction,
  toggleRedirectAction,
} from "@/features/admin/redirects/actions";

/** Activar/desactivar y eliminar una redirección. */
export function RedirectActions({
  redirectId,
  isActive,
  fromPath,
}: {
  redirectId: string;
  isActive: boolean;
  fromPath: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = React.useTransition();

  const run = (task: () => Promise<{ ok: boolean; message: string }>) => {
    startTransition(async () => {
      try {
        const result = await task();
        if (result.ok) {
          toast.success(result.message);
          router.refresh();
        } else {
          toast.error(result.message);
        }
      } catch {
        toast.error("No fue posible completar la acción.");
      }
    });
  };

  return (
    <div className="flex items-center justify-end gap-1">
      <Button
        size="sm"
        variant="outline"
        disabled={pending}
        onClick={() =>
          run(() => toggleRedirectAction({ id: redirectId, isActive: !isActive }))
        }
      >
        <Power aria-hidden="true" className="size-4" />
        {isActive ? "Desactivar" : "Activar"}
      </Button>
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button size="sm" variant="ghost" disabled={pending}>
            <Trash2 aria-hidden="true" className="size-4" />
            Eliminar
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar la redirección?</AlertDialogTitle>
            <AlertDialogDescription>
              Se eliminará la regla de «{fromPath}». Los enlaces entrantes dejarán de
              redirigirse y el contador de impactos se perderá.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => run(() => deleteRedirectAction(redirectId))}>
              Sí, eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
