"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { CalculatorIcon } from "@/features/calculators/icon-map";
import { createCategoryAction, updateCategoryAction } from "@/features/admin/categories/actions";
import {
  categoryFormSchema,
  categoryKindLabels,
  type CategoryFormValues,
} from "@/features/admin/categories/schemas";
import { CALCULATOR_ICON_NAMES } from "@/features/admin/calculators/icon-names";
import type { AdminActionResult } from "@/features/admin/lib/action-result";

export type CategoryFormProps = {
  mode: "create" | "edit";
  categoryId?: string;
  defaultValues: CategoryFormValues;
};

function SelectField({
  id,
  label,
  error,
  description,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {description ? (
        <p className="text-small text-muted-foreground">{description}</p>
      ) : null}
      {error ? (
        <p role="alert" className="text-small font-medium text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function CategoryForm({ mode, categoryId, defaultValues }: CategoryFormProps) {
  const router = useRouter();
  const [globalError, setGlobalError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();

  const form = useForm<CategoryFormValues>({
    resolver: zodResolver(categoryFormSchema),
    defaultValues,
    mode: "onBlur",
  });

  const {
    control,
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = form;

  const disabled = pending || isSubmitting;

  const onSubmit = handleSubmit((values) => {
    setGlobalError(null);
    startTransition(async () => {
      const result: AdminActionResult<{ id: string }> =
        mode === "create"
          ? await createCategoryAction(values)
          : await updateCategoryAction(categoryId ?? "", values);

      if (!result.ok) {
        setGlobalError(result.message);
        if (result.fieldErrors) {
          for (const [key, messages] of Object.entries(result.fieldErrors)) {
            if (key === "_form") continue;
            setError(key as keyof CategoryFormValues, {
              type: "server",
              message: messages[0] ?? "Valor inválido.",
            });
          }
        }
        toast.error(result.message);
        return;
      }

      toast.success(result.message);
      router.push("/admin/categorias");
      router.refresh();
    });
  });

  return (
    <form onSubmit={onSubmit} className="space-y-6" noValidate>
      {globalError ? (
        <Alert variant="destructive">
          <AlertTitle>No se pudo guardar</AlertTitle>
          <AlertDescription>{globalError}</AlertDescription>
        </Alert>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-h4">Datos de la categoría</CardTitle>
          <CardDescription>
            Las categorías de calculadoras agrupan el catálogo público; las del
            blog agrupan artículos editoriales.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <FormField id="name" label="Nombre" required error={errors.name?.message}>
            <Input {...register("name")} />
          </FormField>

          <FormField
            id="slug"
            label="Slug"
            required
            description="Ruta pública: /calculadoras/<slug> o /blog/<slug>."
            error={errors.slug?.message}
          >
            <Input {...register("slug")} />
          </FormField>

          <Controller
            control={control}
            name="kind"
            render={({ field, fieldState }) => (
              <SelectField
                id="kind"
                label="Tipo"
                error={fieldState.error?.message}
                description="Cambiar el tipo no mueve contenido existente; verifica los elementos asociados."
              >
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger id="kind">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="CALCULATOR">
                      {categoryKindLabels.CALCULATOR}
                    </SelectItem>
                    <SelectItem value="BLOG">{categoryKindLabels.BLOG}</SelectItem>
                  </SelectContent>
                </Select>
              </SelectField>
            )}
          />

          <FormField
            id="order"
            label="Orden"
            required
            description="Número menor = aparece antes."
            error={errors.order?.message}
          >
            <Input type="number" inputMode="numeric" min={0} {...register("order")} />
          </FormField>

          <Controller
            control={control}
            name="icon"
            render={({ field, fieldState }) => (
              <SelectField
                id="icon"
                label="Icono"
                error={fieldState.error?.message}
                description="Se muestra en la navegación y las tarjetas del sitio."
              >
                <div className="flex items-center gap-2">
                  <span className="grid size-11 place-items-center rounded-md border border-border bg-card">
                    <CalculatorIcon name={field.value || "Folder"} className="size-5" />
                  </span>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="icon">
                      <SelectValue placeholder="Sin icono" />
                    </SelectTrigger>
                    <SelectContent>
                      {CALCULATOR_ICON_NAMES.map((icon) => (
                        <SelectItem key={icon} value={icon}>
                          {icon}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </SelectField>
            )}
          />

          <FormField
            id="color"
            label="Color"
            description="Hexadecimal de marca, por ejemplo #2563EB. Opcional."
            error={errors.color?.message}
          >
            <Input {...register("color")} placeholder="#2563EB" />
          </FormField>

          <div className="grid gap-2">
            <Label htmlFor="isActive">Activa</Label>
            <Controller
              control={control}
              name="isActive"
              render={({ field }) => (
                <div className="flex min-h-11 items-center gap-3">
                  <Switch
                    id="isActive"
                    checked={field.value}
                    onCheckedChange={field.onChange}
                  />
                  <span className="text-small text-muted-foreground">
                    Las categorías inactivas no se muestran en el sitio público.
                  </span>
                </div>
              )}
            />
          </div>

          <FormField
            id="description"
            label="Descripción"
            error={errors.description?.message}
            className="sm:col-span-2"
          >
            <Textarea rows={3} {...register("description")} />
          </FormField>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-h4">SEO</CardTitle>
          <CardDescription>
            Metadatos de la página de categoría. Opcionales.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <FormField id="seoTitle" label="Título SEO" error={errors.seoTitle?.message}>
            <Input {...register("seoTitle")} />
          </FormField>
          <FormField
            id="seoDescription"
            label="Meta descripción"
            error={errors.seoDescription?.message}
          >
            <Textarea rows={3} {...register("seoDescription")} />
          </FormField>
        </CardContent>
      </Card>

      <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="ghost" onClick={() => router.push("/admin/categorias")}>
          Cancelar
        </Button>
        <Button type="submit" disabled={disabled}>
          {disabled ? "Guardando…" : mode === "create" ? "Crear categoría" : "Guardar cambios"}
        </Button>
      </div>
    </form>
  );
}
