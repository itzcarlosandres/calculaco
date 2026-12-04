"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import { toast } from "sonner";
import { RotateCcw, Trash2 } from "lucide-react";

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
  restorePageAction,
  trashPageAction,
} from "@/features/admin/pages/actions";

/** Acciones de una página: enviar a papelera o restaurarla. */
export function PageActions({
  pageId,
  isSystem,
  inTrash,
}: {
  pageId: string;
  isSystem: boolean;
  inTrash: boolean;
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

  if (inTrash) {
    return (
      <Button
        size="sm"
        variant="outline"
        disabled={pending}
        onClick={() => run(() => restorePageAction(pageId))}
      >
        <RotateCcw aria-hidden="true" className="size-4" />
        Restaurar
      </Button>
    );
  }

  if (isSystem) {
    return (
      <Button size="sm" variant="ghost" disabled title="Las páginas del sistema no se pueden eliminar">
        Página del sistema
      </Button>
    );
  }

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button size="sm" variant="ghost" disabled={pending}>
          <Trash2 aria-hidden="true" className="size-4" />
          Papelera
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>¿Mover la página a la papelera?</AlertDialogTitle>
          <AlertDialogDescription>
            Dejará de estar disponible en el sitio. Puedes restaurarla después
            (se restaura como borrador).
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction onClick={() => run(() => trashPageAction(pageId))}>
            Sí, mover
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
