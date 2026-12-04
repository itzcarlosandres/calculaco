"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, Pencil, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  deleteMenuItemAction,
  moveMenuItemAction,
} from "@/features/admin/menus/actions";

/** Controles de orden y borrado de un ítem de menú. */
export function MenuItemActions({
  itemId,
  label,
  isFirst,
  isLast,
  onEdit,
}: {
  itemId: string;
  label: string;
  isFirst: boolean;
  isLast: boolean;
  onEdit?: () => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = React.useTransition();

  const run = (
    task: () => Promise<{ ok: boolean; message: string }>,
  ) => {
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
    <div className="flex items-center gap-1">
      {onEdit ? (
        <Button
          size="icon"
          variant="ghost"
          aria-label={`Editar ${label}`}
          title="Editar ítem"
          onClick={onEdit}
          disabled={pending}
          className="size-9 min-h-9"
        >
          <Pencil aria-hidden="true" className="size-4" />
        </Button>
      ) : null}
      <Button
        size="icon"
        variant="ghost"
        aria-label={`Subir ${label}`}
        title="Subir"
        disabled={pending || isFirst}
        onClick={() => run(() => moveMenuItemAction(itemId, "up"))}
        className="size-9 min-h-9"
      >
        <ArrowUp aria-hidden="true" className="size-4" />
      </Button>
      <Button
        size="icon"
        variant="ghost"
        aria-label={`Bajar ${label}`}
        title="Bajar"
        disabled={pending || isLast}
        onClick={() => run(() => moveMenuItemAction(itemId, "down"))}
        className="size-9 min-h-9"
      >
        <ArrowDown aria-hidden="true" className="size-4" />
      </Button>
      <Button
        size="icon"
        variant="ghost"
        aria-label={`Eliminar ${label}`}
        title="Eliminar ítem"
        disabled={pending}
        onClick={() => run(() => deleteMenuItemAction(itemId))}
        className="size-9 min-h-9 text-destructive"
      >
        <Trash2 aria-hidden="true" className="size-4" />
      </Button>
    </div>
  );
}
