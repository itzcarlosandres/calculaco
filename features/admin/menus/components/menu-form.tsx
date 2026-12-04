"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import * as React from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  createMenuAction,
  updateMenuAction,
} from "@/features/admin/menus/actions";
import {
  menuFormSchema,
  type MenuFormValues,
} from "@/features/admin/menus/schemas";
import {
  MENU_LOCATIONS,
  MENU_LOCATION_HINTS,
  MENU_LOCATION_LABELS,
} from "@/features/admin/menus/lib/locations";

/**
 * Formulario de menú (clave, nombre, ubicación y visibilidad).
 *
 * La clave identifica el menú en el sitio y no debería cambiar sin coordinar con
 * quien consume el menú; se valida el formato y la unicidad en el servidor.
 */
export function MenuForm({
  mode,
  menuId,
  initialValues,
}: {
  mode: "create" | "edit";
  menuId?: string;
  initialValues: MenuFormValues;
}) {
  const router = useRouter();
  const [formError, setFormError] = React.useState<string | null>(null);

  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<MenuFormValues>({
    resolver: zodResolver(menuFormSchema),
    defaultValues: initialValues,
  });

  const location = useWatch({ control, name: "location" });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      const result =
        mode === "create"
          ? await createMenuAction(values)
          : await updateMenuAction(menuId ?? "", values);
      if (!result.ok) {
        setFormError(result.message);
        toast.error(result.message);
        return;
      }
      toast.success(result.message);
      if (mode === "create") {
        router.push(`/admin/menus/${result.data.id}`);
      }
      router.refresh();
    } catch {
      const message = "No fue posible guardar el menú. Inténtalo de nuevo.";
      setFormError(message);
      toast.error(message);
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      {formError ? (
        <p role="alert" className="rounded-md border border-destructive/30 bg-danger-soft px-3 py-2 text-small text-danger-soft-foreground">
          {formError}
        </p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          id="menu-key"
          label="Clave"
          description="Identificador estable, por ejemplo header-main."
          required
          error={errors.key?.message}
        >
          <Input {...register("key")} />
        </FormField>
        <FormField id="menu-name" label="Nombre" required error={errors.name?.message}>
          <Input {...register("name")} />
        </FormField>
        <FormField
          id="menu-location"
          label="Ubicación"
          description={MENU_LOCATION_HINTS[location]}
          error={errors.location?.message}
        >
          <select
            id="menu-location"
            className="flex h-11 w-full rounded-md border border-input bg-card px-3 py-2 text-body shadow-soft outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
            {...register("location")}
          >
            {MENU_LOCATIONS.map((value) => (
              <option key={value} value={value}>
                {MENU_LOCATION_LABELS[value]}
              </option>
            ))}
          </select>
        </FormField>
        <div className="flex items-end pb-1">
          <div className="flex items-start gap-2">
            <Controller
              control={control}
              name="isActive"
              render={({ field }) => (
                <Checkbox
                  id="menu-active"
                  checked={field.value}
                  onCheckedChange={(value) => field.onChange(value === true)}
                />
              )}
            />
            <div>
              <Label htmlFor="menu-active">Menú activo</Label>
              <p className="text-caption text-muted-foreground">
                Si se desactiva, el sitio deja de renderizarlo.
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting
            ? "Guardando…"
            : mode === "create"
              ? "Crear menú"
              : "Guardar cambios"}
        </Button>
        <Button type="button" variant="ghost" onClick={() => router.push("/admin/menus")}>
          Volver al listado
        </Button>
      </div>
    </form>
  );
}
