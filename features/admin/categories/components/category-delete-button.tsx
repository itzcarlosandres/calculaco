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
import { Button } from "@/components/ui/button";
import { deleteCategoryAction } from "@/features/admin/categories/actions";

/**
 * Eliminación definitiva de una categoría sin contenido asociado. Si tiene
 * calculadoras o artículos, el servidor lo rechaza y la UI muestra el motivo.
 * Al eliminarla con éxito se vuelve al listado (la vista actual ya no existe).
 */
export function CategoryDeleteButton({
  categoryId,
  categoryName,
  calculatorCount,
  articleCount,
}: {
  categoryId: string;
  categoryName: string;
  calculatorCount: number;
  articleCount: number;
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [pending, startTransition] = React.useTransition();
  const hasContent = calculatorCount > 0 || articleCount > 0;

  function handleDelete(event: React.MouseEvent<HTMLButtonElement>) {
    event.preventDefault();
    startTransition(async () => {
      try {
        const result = await deleteCategoryAction(categoryId);
        if (result.ok) {
          toast.success(result.message);
          router.push("/admin/categorias");
          router.refresh();
        } else {
          toast.error(result.message);
        }
      } catch {
        toast.error("No fue posible eliminar la categoría.");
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
          variant="destructive"
          size="sm"
          disabled={hasContent || pending}
          title={
            hasContent
              ? "Tiene contenido asociado: desactívala en lugar de eliminarla."
              : undefined
          }
        >
          {pending ? "Eliminando…" : "Eliminar categoría"}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>¿Eliminar «{categoryName}»?</AlertDialogTitle>
          <AlertDialogDescription>
            La categoría se eliminará de forma definitiva. Esta acción queda
            registrada en la auditoría y no se puede deshacer.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            onClick={handleDelete}
            disabled={pending}
            className="bg-destructive text-destructive-foreground hover:bg-destructive-hover"
          >
            {pending ? "Eliminando…" : "Eliminar definitivamente"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
