"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm, useWatch, type UseFormSetError } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { ExternalLink, Save } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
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
import { createCalculatorAction, updateCalculatorAction } from "@/features/admin/calculators/actions";
import {
  CALCULATOR_ICON_NAMES,
  calculatorFormSchema,
  calculatorStatusLabels,
  type CalculatorFormValues,
} from "@/features/admin/calculators/form-schema";

/**
 * Formulario de calculadora (React Hook Form + Zod).
 *
 * - El motor (`engineKey`) solo se puede elegir del registro tipado.
 * - El icono solo del mapa explícito de iconos.
 * - El estado publicado/archivado solo aparece si el usuario tiene el permiso.
 * - Nunca se ejecuta código del formulario: la documentación HTML se sanitiza en
 *   el servidor antes de guardarse.
 */

export type CalculatorFormProps = {
  mode: "create" | "edit";
  calculatorId?: string;
  categories: Array<{ id: string; name: string; slug: string }>;
  engines: Array<{ engineKey: string; name: string; slug: string; category: string }>;
  related: Array<{ id: string; name: string; category: string }>;
  defaultValues: CalculatorFormValues;
  canPublish: boolean;
  canArchive: boolean;
  publicUrl?: string | null;
};

function FieldMessage({
  id,
  error,
  description,
}: {
  id: string;
  error?: string;
  description?: string;
}) {
  return (
    <>
      {description ? (
        <p id={`${id}-description`} className="text-small text-muted-foreground">
          {description}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-small font-medium text-destructive">
          {error}
        </p>
      ) : null}
    </>
  );
}

function SelectField({
  id,
  label,
  description,
  error,
  required = false,
  children,
}: {
  id: string;
  label: string;
  description?: string;
  error?: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>
        {label}
        {required ? (
          <span aria-hidden="true" className="text-destructive">
            *
          </span>
        ) : null}
      </Label>
      {children}
      <FieldMessage id={id} error={error} description={description} />
    </div>
  );
}

export function CalculatorForm({
  mode,
  calculatorId,
  categories,
  engines,
  related,
  defaultValues,
  canPublish,
  canArchive,
  publicUrl,
}: CalculatorFormProps) {
  const router = useRouter();
  const [globalError, setGlobalError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();

  const form = useForm<CalculatorFormValues>({
    resolver: zodResolver(calculatorFormSchema),
    defaultValues,
    mode: "onBlur",
  });

  const {
    control,
    handleSubmit,
    register,
    setError,
    formState: { errors, isSubmitting },
  } = form;

  const selectedIcon = useWatch({ control, name: "icon" });
  const selectedEngine = useWatch({ control, name: "engineKey" });

  function applyServerErrors(
    fieldErrors: Record<string, string[]> | undefined,
    setFormError: UseFormSetError<CalculatorFormValues>,
  ) {
    if (!fieldErrors) return;
    for (const [key, messages] of Object.entries(fieldErrors)) {
      if (key === "_form") {
        setGlobalError(messages[0] ?? "Revisa el formulario.");
        continue;
      }
      setFormError(key as keyof CalculatorFormValues, {
        type: "server",
        message: messages[0] ?? "Valor inválido.",
      });
    }
  }

  const onSubmit = handleSubmit((values) => {
    setGlobalError(null);
    startTransition(async () => {
      const result =
        mode === "create"
          ? await createCalculatorAction(values)
          : await updateCalculatorAction(calculatorId ?? "", values);

      if (!result.ok) {
        applyServerErrors(result.fieldErrors, setError);
        setGlobalError(result.message);
        toast.error(result.message);
        return;
      }

      toast.success(result.message);
      router.push("/admin/calculadoras");
      router.refresh();
    });
  });

  const statusOptions = [
    { value: "DRAFT" as const, label: calculatorStatusLabels.DRAFT },
    ...(canPublish || defaultValues.status === "PUBLISHED"
      ? [{ value: "PUBLISHED" as const, label: calculatorStatusLabels.PUBLISHED }]
      : []),
    ...(canArchive || defaultValues.status === "ARCHIVED"
      ? [{ value: "ARCHIVED" as const, label: calculatorStatusLabels.ARCHIVED }]
      : []),
  ];

  const disabled = pending || isSubmitting;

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
          <CardTitle className="text-h4">Ficha de la calculadora</CardTitle>
          <CardDescription>
            Nombre, slug y motor de cálculo. El motor solo puede elegirse del
            registro verificado del proyecto.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <FormField
            id="name"
            label="Nombre"
            required
            error={errors.name?.message}
            className="sm:col-span-2"
          >
            <Input {...register("name")} placeholder="Liquidación laboral" />
          </FormField>

          <FormField
            id="slug"
            label="Slug"
            required
            description="Ruta pública: /calculadoras/<categoría>/<slug>."
            error={errors.slug?.message}
          >
            <Input {...register("slug")} placeholder="liquidacion-laboral" />
          </FormField>

          <FormField
            id="order"
            label="Orden"
            required
            description="Número menor = aparece antes dentro de la categoría."
            error={errors.order?.message}
          >
            <Input type="number" inputMode="numeric" min={0} {...register("order")} />
          </FormField>

          <Controller
            control={control}
            name="categoryId"
            render={({ field, fieldState }) => (
              <SelectField
                id="categoryId"
                label="Categoría"
                required
                error={fieldState.error?.message}
              >
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger id="categoryId" aria-invalid={Boolean(fieldState.error)}>
                    <SelectValue placeholder="Selecciona una categoría" />
                  </SelectTrigger>
                  <SelectContent>
                    {categories.map((category) => (
                      <SelectItem key={category.id} value={category.id}>
                        {category.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </SelectField>
            )}
          />

          <Controller
            control={control}
            name="engineKey"
            render={({ field, fieldState }) => (
              <SelectField
                id="engineKey"
                label="Motor de cálculo"
                required
                description="Claves de calculators/registry.ts. No se puede escribir una clave libre."
                error={fieldState.error?.message}
              >
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger id="engineKey" aria-invalid={Boolean(fieldState.error)}>
                    <SelectValue placeholder="Selecciona un motor registrado" />
                  </SelectTrigger>
                  <SelectContent>
                    {engines.map((engine) => (
                      <SelectItem key={engine.engineKey} value={engine.engineKey}>
                        {engine.name} · {engine.engineKey}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {selectedEngine ? (
                  <p className="text-caption text-muted-foreground">
                    Motor seleccionado: <code>{selectedEngine}</code>
                  </p>
                ) : null}
              </SelectField>
            )}
          />

          <Controller
            control={control}
            name="icon"
            render={({ field, fieldState }) => (
              <SelectField
                id="icon"
                label="Icono"
                required
                error={fieldState.error?.message}
              >
                <div className="flex items-center gap-2">
                  <span className="grid size-11 place-items-center rounded-md border border-border bg-card">
                    <CalculatorIcon name={selectedIcon} className="size-5" />
                  </span>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="icon" aria-invalid={Boolean(fieldState.error)}>
                      <SelectValue placeholder="Elige un icono" />
                    </SelectTrigger>
                    <SelectContent>
                      {CALCULATOR_ICON_NAMES.map((icon) => (
                        <SelectItem key={icon} value={icon}>
                          <span className="flex items-center gap-2">
                            <CalculatorIcon name={icon} className="size-4" />
                            {icon}
                          </span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </SelectField>
            )}
          />

          <FormField
            id="shortDescription"
            label="Descripción corta"
            required
            description="Aparece en tarjetas y resultados de búsqueda (máx. 240)."
            error={errors.shortDescription?.message}
            className="sm:col-span-2"
          >
            <Textarea rows={2} {...register("shortDescription")} />
          </FormField>

          <FormField
            id="longDescription"
            label="Descripción larga"
            description="Introducción editorial de la página pública."
            error={errors.longDescription?.message}
            className="sm:col-span-2"
          >
            <Textarea rows={4} {...register("longDescription")} />
          </FormField>

          <FormField
            id="contentHtml"
            label="Documentación HTML"
            description="Se guarda sanitizada (lib/sanitize): sin scripts ni estilos."
            error={errors.contentHtml?.message}
            className="sm:col-span-2"
          >
            <Textarea rows={10} className="font-mono text-small" {...register("contentHtml")} />
          </FormField>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-h4">Publicación</CardTitle>
          <CardDescription>
            Los borradores no aparecen en el sitio público. Publicar y archivar
            exigen permisos específicos.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Controller
            control={control}
            name="status"
            render={({ field, fieldState }) => (
              <SelectField
                id="status"
                label="Estado"
                required
                error={fieldState.error?.message}
                description={
                  !canPublish && defaultValues.status !== "PUBLISHED"
                    ? "Tu rol no puede publicar; guarda como borrador o deja que un revisor publique."
                    : !canPublish
                      ? "Tu rol no puede cambiar el estado de publicación. Mantener «Publicada» no requiere permiso adicional."
                      : undefined
                }
              >
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger id="status" aria-invalid={Boolean(fieldState.error)}>
                    <SelectValue placeholder="Selecciona el estado" />
                  </SelectTrigger>
                  <SelectContent>
                    {statusOptions.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </SelectField>
            )}
          />

          <div className="grid gap-2">
            <Label htmlFor="featured">Destacada</Label>
            <Controller
              control={control}
              name="featured"
              render={({ field }) => (
                <div className="flex min-h-11 items-center gap-3">
                  <Switch
                    id="featured"
                    checked={field.value}
                    onCheckedChange={field.onChange}
                  />
                  <span className="text-small text-muted-foreground">
                    Mostrar en la sección de destacadas del inicio.
                  </span>
                </div>
              )}
            />
          </div>

          <div className="grid gap-2">
            <Label htmlFor="adExcluded">Excluir publicidad</Label>
            <Controller
              control={control}
              name="adExcluded"
              render={({ field }) => (
                <div className="flex min-h-11 items-center gap-3">
                  <Switch
                    id="adExcluded"
                    checked={field.value}
                    onCheckedChange={field.onChange}
                  />
                  <span className="text-small text-muted-foreground">
                    No mostrar espacios publicitarios en esta calculadora.
                  </span>
                </div>
              )}
            />
          </div>

          <FormField
            id="changeNote"
            label="Nota del cambio"
            description="Se guarda en la versión y en la auditoría."
            error={errors.changeNote?.message}
            className="sm:col-span-2"
          >
            <Input {...register("changeNote")} placeholder="Ajuste de descripción y SEO" />
          </FormField>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-h4">SEO</CardTitle>
          <CardDescription>
            Sobrescribe los metadatos de la página pública. Déjalo vacío para usar
            el nombre y la descripción corta.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <FormField
            id="seoTitle"
            label="Título SEO"
            description="Máximo 70 caracteres."
            error={errors.seoTitle?.message}
          >
            <Input {...register("seoTitle")} />
          </FormField>
          <FormField
            id="seoDescription"
            label="Meta descripción"
            description="Máximo 180 caracteres."
            error={errors.seoDescription?.message}
          >
            <Textarea rows={3} {...register("seoDescription")} />
          </FormField>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-h4">Calculadoras relacionadas</CardTitle>
          <CardDescription>
            Se muestran al final de la página pública (hasta 12).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Controller
            control={control}
            name="relatedIds"
            render={({ field, fieldState }) => (
              <div className="grid gap-2">
                <ScrollArea className="max-h-64 rounded-md border border-border">
                  <ul className="grid gap-1 p-2">
                    {related.length === 0 ? (
                      <li className="p-2 text-small text-muted-foreground">
                        No hay otras calculadoras registradas todavía.
                      </li>
                    ) : null}
                    {related.map((option) => {
                      const checked = field.value.includes(option.id);
                      const checkboxId = `related-${option.id}`;
                      return (
                        <li key={option.id} className="flex items-center gap-2">
                          <Checkbox
                            id={checkboxId}
                            checked={checked}
                            onCheckedChange={(value) => {
                              if (value === true) {
                                field.onChange([...field.value, option.id]);
                              } else {
                                field.onChange(
                                  field.value.filter((id) => id !== option.id),
                                );
                              }
                            }}
                          />
                          <Label htmlFor={checkboxId} className="font-normal">
                            {option.name}
                            <span className="text-caption text-muted-foreground">
                              {option.category}
                            </span>
                          </Label>
                        </li>
                      );
                    })}
                  </ul>
                </ScrollArea>
                <FieldMessage
                  id="relatedIds"
                  error={fieldState.error?.message}
                  description={`${field.value.length} seleccionada(s).`}
                />
              </div>
            )}
          />
        </CardContent>
      </Card>

      <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
        {publicUrl ? (
          <Button asChild variant="outline">
            <a href={publicUrl} target="_blank" rel="noopener noreferrer">
              <ExternalLink aria-hidden="true" className="size-4" />
              Vista previa pública
            </a>
          </Button>
        ) : null}
        <Button type="button" variant="ghost" onClick={() => router.push("/admin/calculadoras")}>
          Cancelar
        </Button>
        <Button type="submit" disabled={disabled}>
          <Save aria-hidden="true" className="size-4" />
          {disabled
            ? "Guardando…"
            : mode === "create"
              ? "Crear calculadora"
              : "Guardar cambios"}
        </Button>
      </div>
    </form>
  );
}
