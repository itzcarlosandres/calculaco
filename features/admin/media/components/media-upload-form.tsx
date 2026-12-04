"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import { toast } from "sonner";
import { Upload } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { uploadMediaAction } from "@/features/admin/media/actions";
import { describeUploadLimits } from "@/features/admin/media/schemas";

/**
 * Subida real de archivos a la biblioteca.
 *
 * Se envía como `FormData` (multipart) a una Server Action, que impone la
 * allowlist de MIME, el tamaño máximo y el `alt` obligatorio antes de escribir
 * en `MEDIA_ROOT`. El servidor nunca confía en las validaciones del navegador.
 */
export function MediaUploadForm() {
  const router = useRouter();
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const formRef = React.useRef<HTMLFormElement>(null);

  const onSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    const form = event.currentTarget;
    const formData = new FormData(form);
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) {
      setError("Selecciona un archivo.");
      return;
    }

    setPending(true);
    try {
      const result = await uploadMediaAction(formData);
      if (!result.ok) {
        setError(result.message);
        toast.error(result.message);
        return;
      }
      toast.success(result.message);
      formRef.current?.reset();
      router.refresh();
    } catch {
      const message =
        "No fue posible subir el archivo. Revisa tu conexión e inténtalo de nuevo.";
      setError(message);
      toast.error(message);
    } finally {
      setPending(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Subir archivo</CardTitle>
      </CardHeader>
      <CardContent>
        <form ref={formRef} onSubmit={onSubmit} className="grid gap-4" noValidate>
          <p className="text-small text-muted-foreground">
            {describeUploadLimits()}
          </p>

          <FormField
            id="media-file"
            label="Archivo"
            description="Se guarda en el almacenamiento del servidor, fuera de la carpeta pública."
            required
          >
            <Input
              id="media-file"
              name="file"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif,image/gif,application/pdf"
              required
              className="py-2"
            />
          </FormField>

          <FormField
            id="media-alt"
            label="Texto alternativo"
            description="Obligatorio: describe el contenido para lectores de pantalla (mín. 3 caracteres)."
            required
          >
            <Input id="media-alt" name="alt" maxLength={300} required />
          </FormField>

          <FormField
            id="media-caption"
            label="Pie de foto (opcional)"
            description="Contexto breve que se muestra bajo la imagen."
          >
            <Textarea
              id="media-caption"
              name="caption"
              maxLength={500}
              className="min-h-20"
            />
          </FormField>

          {error ? (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}

          <div className="flex items-center gap-2">
            <Button type="submit" disabled={pending}>
              <Upload aria-hidden="true" className="size-4" />
              {pending ? "Subiendo…" : "Subir a la biblioteca"}
            </Button>
            <p className="text-caption text-muted-foreground">
              El archivo se registra con checksum SHA-256 y sus dimensiones reales.
            </p>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
