"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import { toast } from "sonner";
import { Save, Trash2 } from "lucide-react";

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
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  deleteMediaAction,
  updateMediaAction,
} from "@/features/admin/media/actions";

/**
 * Edición de metadatos y borrado de un archivo.
 *
 * El borrado lo rechaza el servidor si el archivo está referenciado por algún
 * artículo (imagen destacada, HTML u OG); el mensaje de error explica el motivo.
 */
export function MediaMetadataForm({
  id,
  altText,
  caption,
  credit,
  isImage,
}: {
  id: string;
  altText: string | null;
  caption: string | null;
  credit: string | null;
  isImage: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = React.useTransition();
  const [alt, setAlt] = React.useState(altText ?? "");
  const [captionValue, setCaptionValue] = React.useState(caption ?? "");
  const [creditValue, setCreditValue] = React.useState(credit ?? "");

  const save = () => {
    startTransition(async () => {
      try {
        const result = await updateMediaAction({
          id,
          altText: alt,
          caption: captionValue,
          credit: creditValue,
        });
        if (result.ok) {
          toast.success(result.message);
          router.refresh();
        } else {
          toast.error(result.message);
        }
      } catch {
        toast.error("No fue posible guardar los metadatos.");
      }
    });
  };

  const remove = () => {
    startTransition(async () => {
      try {
        const result = await deleteMediaAction(id);
        if (result.ok) {
          toast.success(result.message);
          router.refresh();
        } else {
          toast.error(result.message);
        }
      } catch {
        toast.error("No fue posible borrar el archivo.");
      }
    });
  };

  return (
    <div className="grid gap-2">
      <div className="grid gap-1">
        <label
          htmlFor={`media-alt-${id}`}
          className="text-caption font-medium text-muted-foreground"
        >
          Texto alternativo
        </label>
        <Input
          id={`media-alt-${id}`}
          value={alt}
          maxLength={300}
          onChange={(event) => setAlt(event.target.value)}
          className="h-9"
        />
      </div>
      <div className="grid gap-1">
        <label
          htmlFor={`media-caption-${id}`}
          className="text-caption font-medium text-muted-foreground"
        >
          Pie de foto
        </label>
        <Textarea
          id={`media-caption-${id}`}
          value={captionValue}
          maxLength={500}
          onChange={(event) => setCaptionValue(event.target.value)}
          className="min-h-16"
        />
      </div>
      <div className="grid gap-1">
        <label
          htmlFor={`media-credit-${id}`}
          className="text-caption font-medium text-muted-foreground"
        >
          Crédito
        </label>
        <Input
          id={`media-credit-${id}`}
          value={creditValue}
          maxLength={200}
          onChange={(event) => setCreditValue(event.target.value)}
          className="h-9"
        />
      </div>
      <div className="flex flex-wrap items-center gap-2 pt-1">
        <Button size="sm" disabled={pending} onClick={save}>
          <Save aria-hidden="true" className="size-4" />
          Guardar metadatos
        </Button>
        {isImage ? null : null}
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button size="sm" variant="ghost" disabled={pending}>
              <Trash2 aria-hidden="true" className="size-4" />
              Borrar
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>¿Borrar este archivo?</AlertDialogTitle>
              <AlertDialogDescription>
                Solo se elimina si ningún artículo lo referencia. El archivo se
                borra del almacenamiento y no se puede recuperar.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <AlertDialogAction onClick={remove}>Sí, borrar</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </div>
  );
}
