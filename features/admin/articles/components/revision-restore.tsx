"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import { toast } from "sonner";
import { RotateCcw } from "lucide-react";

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
import { restoreArticleRevisionAction } from "@/features/admin/articles/actions";

/**
 * Restaura una revisión anterior como versión nueva.
 *
 * No reescribe el historial: crea una revisión nueva con el contenido restaurado
 * y deja auditoría. La confirmación explica el efecto antes de ejecutar.
 */
export function RevisionRestoreButton({
  articleId,
  revisionId,
  revisionVersion,
  isCurrent,
}: {
  articleId: string;
  revisionId: string;
  revisionVersion: number;
  isCurrent: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = React.useTransition();

  if (isCurrent) {
    return (
      <Button size="sm" variant="ghost" disabled>
        Versión actual
      </Button>
    );
  }

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button size="sm" variant="outline" disabled={pending}>
          <RotateCcw aria-hidden="true" className="size-4" />
          Restaurar
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            ¿Restaurar la versión {revisionVersion}?
          </AlertDialogTitle>
          <AlertDialogDescription>
            El contenido de esa versión se copiará al artículo como una versión
            nueva. El historial existente se conserva y la acción queda auditada.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            onClick={() =>
              startTransition(async () => {
                try {
                  const result = await restoreArticleRevisionAction({
                    articleId,
                    revisionId,
                    note: `Restauración manual de la versión ${revisionVersion}`,
                  });
                  if (result.ok) {
                    toast.success(result.message);
                    router.refresh();
                  } else {
                    toast.error(result.message);
                  }
                } catch {
                  toast.error(
                    "No fue posible restaurar la versión. Inténtalo de nuevo.",
                  );
                }
              })
            }
          >
            Sí, restaurar
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
