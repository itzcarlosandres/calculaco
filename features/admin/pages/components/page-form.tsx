"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import * as React from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import {
  createPageAction,
  updatePageAction,
} from "@/features/admin/pages/actions";
import {
  pageFormSchema,
  type PageFormValues,
} from "@/features/admin/pages/schemas";
import { RichTextEditor } from "@/features/admin/articles/components/rich-text-editor";
import { pageStatusLabel } from "@/features/admin/format";

/**
 * Formulario de página administrable (crear y editar).
 *
 * Las páginas del sistema (`isSystem`) conservan su slug: el campo se muestra
 * deshabilitado y el servidor vuelve a imponer la regla.
 */

const selectClassName =
  "flex h-11 w-full rounded-md border border-input bg-card px-3 py-2 text-body text-foreground shadow-soft outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-60";

export type PageFormProps = {
  mode: "create" | "edit";
  pageId?: string;
  initialValues: PageFormValues;
  isSystem: boolean;
};

export function PageForm({ mode, pageId, initialValues, isSystem }: PageFormProps) {
  const router = useRouter();
  const [formError, setFormError] = React.useState<string | null>(null);

  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<PageFormValues>({
    resolver: zodResolver(pageFormSchema),
    defaultValues: initialValues,
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      const result =
        mode === "create"
          ? await createPageAction(values)
          : await updatePageAction(pageId ?? "", values);

      if (!result.ok) {
        setFormError(result.message);
        toast.error(result.message);
        return;
      }
      toast.success(result.message);
      if (mode === "create") {
        router.push(`/admin/paginas/${result.data.id}`);
      }
      router.refresh();
    } catch {
      const message =
        "No fue posible guardar la página. Revisa tu conexión e inténtalo de nuevo.";
      setFormError(message);
      toast.error(message);
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-6">
      {formError ? (
        <Alert variant="destructive">
          <AlertTitle>No se guardaron los cambios</AlertTitle>
          <AlertDescription>{formError}</AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <Card>
          <CardHeader>
            <CardTitle>Contenido</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4">
            <FormField id="page-title" label="Título" required error={errors.title?.message}>
              <Input {...register("title")} />
            </FormField>

            <FormField
              id="page-slug"
              label="Slug (URL)"
              description={
                isSystem
                  ? "Página del sistema: el slug está fijado y no se puede cambiar."
                  : "Ruta pública: /paginas/<slug>. Se genera desde el título si está vacío."
              }
              error={errors.slug?.message}
            >
              <Input {...register("slug")} disabled={isSystem} />
            </FormField>

            <div className="grid gap-2">
              <Label htmlFor="page-content">Contenido</Label>
              <Controller
                control={control}
                name="contentHtml"
                render={({ field }) => (
                  <RichTextEditor
                    id="page-content"
                    value={field.value}
                    onChange={field.onChange}
                    invalid={Boolean(errors.contentHtml)}
                  />
                )}
              />
              {errors.contentHtml?.message ? (
                <p role="alert" className="text-small font-medium text-destructive">
                  {errors.contentHtml.message}
                </p>
              ) : (
                <p className="text-small text-muted-foreground">
                  El HTML se sanitiza antes de guardarse.
                </p>
              )}
            </div>
          </CardContent>
        </Card>

        <div className="grid gap-6 self-start">
          <Card>
            <CardHeader>
              <CardTitle>Publicación</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4">
              <FormField
                id="page-status"
                label="Estado"
                error={errors.status?.message}
              >
                <select id="page-status" className={selectClassName} {...register("status")}>
                  <option value="DRAFT">{pageStatusLabel("DRAFT").label}</option>
                  <option value="PUBLISHED">{pageStatusLabel("PUBLISHED").label}</option>
                  <option value="ARCHIVED">{pageStatusLabel("ARCHIVED").label}</option>
                </select>
              </FormField>

              <div className="flex items-start gap-2">
                <Controller
                  control={control}
                  name="noindex"
                  render={({ field }) => (
                    <Checkbox
                      id="page-noindex"
                      checked={field.value}
                      onCheckedChange={(value) => field.onChange(value === true)}
                    />
                  )}
                />
                <div>
                  <Label htmlFor="page-noindex">Excluir de buscadores (noindex)</Label>
                  <p className="text-caption text-muted-foreground">
                    La página sigue accesible por URL, pero no se indexa.
                  </p>
                </div>
              </div>

              <FormField
                id="page-change-note"
                label="Nota de cambio"
                description="Queda en la auditoría del panel."
                error={errors.changeNote?.message}
              >
                <Input {...register("changeNote")} />
              </FormField>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>SEO</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4">
              <FormField
                id="page-seo-title"
                label="Título SEO"
                description="Máximo 70 caracteres."
                error={errors.seoTitle?.message}
              >
                <Input {...register("seoTitle")} />
              </FormField>
              <FormField
                id="page-seo-description"
                label="Metadescripción"
                description="Máximo 200 caracteres."
                error={errors.seoDescription?.message}
              >
                <Textarea {...register("seoDescription")} className="min-h-20" />
              </FormField>
            </CardContent>
          </Card>
        </div>
      </div>

      <Separator />

      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting
            ? "Guardando…"
            : mode === "create"
              ? "Crear página"
              : "Guardar cambios"}
        </Button>
        <Button type="button" variant="ghost" onClick={() => router.push("/admin/paginas")}>
          Volver al listado
        </Button>
      </div>
    </form>
  );
}
