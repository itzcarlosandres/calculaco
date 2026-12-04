"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import { toast } from "sonner";
import {
  Archive,
  CheckCircle2,
  Eye,
  RotateCcw,
  Send,
  Trash2,
  TriangleAlert,
} from "lucide-react";

import { Button } from "@/components/ui/button";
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
import {
  changeArticleStatusAction,
  publishScheduledArticlesAction,
  purgeArticleAction,
  restoreArticleAction,
  trashArticleAction,
} from "@/features/admin/articles/actions";

/**
 * Acciones rápidas sobre un artículo.
 *
 * No hay botones decorativos: cada control que se muestra puede ejecutarse con
 * los permisos del usuario y todos pasan por la Server Action correspondiente
 * (permiso + Zod + auditoría). Las acciones destructivas piden confirmación.
 */

export type ArticleActionsProps = {
  articleId: string;
  status: string;
  canUpdate: boolean;
  canPublish: boolean;
  canApprove: boolean;
  canDelete: boolean;
  isSuperAdmin: boolean;
  inTrash: boolean;
  previewHref: string;
};

export function ArticleActions({
  articleId,
  status,
  canUpdate,
  canPublish,
  canApprove,
  canDelete,
  isSuperAdmin,
  inTrash,
  previewHref,
}: ArticleActionsProps) {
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
        toast.error("No fue posible completar la acción. Inténtalo de nuevo.");
      }
    });
  };

  if (inTrash) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        {canDelete ? (
          <Button
            size="sm"
            variant="outline"
            disabled={pending}
            onClick={() => run(() => restoreArticleAction(articleId))}
          >
            <RotateCcw aria-hidden="true" className="size-4" />
            Restaurar
          </Button>
        ) : null}
        {isSuperAdmin ? (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button size="sm" variant="destructive" disabled={pending}>
                <TriangleAlert aria-hidden="true" className="size-4" />
                Eliminar definitivamente
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>
                  ¿Eliminar el artículo definitivamente?
                </AlertDialogTitle>
                <AlertDialogDescription>
                  Se borrarán el artículo y todo su historial de revisiones. Esta
                  acción no se puede deshacer.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                <AlertDialogAction
                  onClick={() => run(() => purgeArticleAction(articleId))}
                >
                  Sí, eliminar
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        ) : null}
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button size="sm" variant="outline" asChild>
        <a href={previewHref} target="_blank" rel="noopener noreferrer">
          <Eye aria-hidden="true" className="size-4" />
          Vista previa
        </a>
      </Button>

      {canUpdate && status === "DRAFT" ? (
        <Button
          size="sm"
          variant="outline"
          disabled={pending}
          onClick={() =>
            run(() =>
              changeArticleStatusAction({
                id: articleId,
                status: "PENDING_REVIEW",
              }),
            )
          }
        >
          <Send aria-hidden="true" className="size-4" />
          Enviar a revisión
        </Button>
      ) : null}

      {canApprove && status === "PENDING_REVIEW" ? (
        <Button
          size="sm"
          disabled={pending}
          onClick={() =>
            run(() =>
              changeArticleStatusAction({ id: articleId, status: "APPROVED" }),
            )
          }
        >
          <CheckCircle2 aria-hidden="true" className="size-4" />
          Aprobar
        </Button>
      ) : null}

      {canPublish && status !== "PUBLISHED" && status !== "ARCHIVED" ? (
        <Button
          size="sm"
          disabled={pending}
          onClick={() =>
            run(() =>
              changeArticleStatusAction({ id: articleId, status: "PUBLISHED" }),
            )
          }
        >
          <CheckCircle2 aria-hidden="true" className="size-4" />
          Publicar
        </Button>
      ) : null}

      {canPublish && status === "PUBLISHED" ? (
        <Button
          size="sm"
          variant="outline"
          disabled={pending}
          onClick={() =>
            run(() =>
              changeArticleStatusAction({ id: articleId, status: "DRAFT" }),
            )
          }
        >
          Despublicar
        </Button>
      ) : null}

      {canUpdate && status !== "ARCHIVED" ? (
        <Button
          size="sm"
          variant="ghost"
          disabled={pending}
          onClick={() =>
            run(() =>
              changeArticleStatusAction({ id: articleId, status: "ARCHIVED" }),
            )
          }
        >
          <Archive aria-hidden="true" className="size-4" />
          Archivar
        </Button>
      ) : null}

      {canDelete ? (
        <Button
          size="sm"
          variant="ghost"
          disabled={pending}
          onClick={() => run(() => trashArticleAction(articleId))}
        >
          <Trash2 aria-hidden="true" className="size-4" />
          Papelera
        </Button>
      ) : null}
    </div>
  );
}

/** Botón del listado: publica los artículos programados ya vencidos. */
export function PublishScheduledButton() {
  const router = useRouter();
  const [pending, startTransition] = React.useTransition();

  return (
    <Button
      variant="outline"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          try {
            const result = await publishScheduledArticlesAction();
            if (result.ok) {
              toast.success(result.message);
              router.refresh();
            } else {
              toast.error(result.message);
            }
          } catch {
            toast.error("No fue posible publicar los artículos programados.");
          }
        })
      }
    >
      Publicar programados vencidos
    </Button>
  );
}
