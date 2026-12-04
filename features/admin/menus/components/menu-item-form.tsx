"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import * as React from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  createMenuItemAction,
  updateMenuItemAction,
} from "@/features/admin/menus/actions";
import {
  menuItemFormSchema,
  type MenuItemFormValues,
} from "@/features/admin/menus/schemas";

/**
 * Formulario de ítem de menú.
 *
 * La URL debe ser una ruta interna (`/...`): el menú no acepta destinos
 * externos arbitrarios. Solo se admite un nivel de anidación; el selector de
 * padre solo ofrece ítems raíz del mismo menú.
 */
export function MenuItemForm({
  menuId,
  parentOptions,
  item,
  onDone,
}: {
  menuId: string;
  parentOptions: { id: string; label: string }[];
  item?: {
    id: string;
    parentId: string | null;
    label: string;
    url: string;
    icon: string | null;
    openInNewTab: boolean;
    isActive: boolean;
  };
  onDone?: () => void;
}) {
  const router = useRouter();
  const isEdit = Boolean(item);

  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<MenuItemFormValues>({
    resolver: zodResolver(menuItemFormSchema),
    defaultValues: {
      menuId,
      parentId: item?.parentId ?? "",
      label: item?.label ?? "",
      url: item?.url ?? "/",
      icon: item?.icon ?? "",
      openInNewTab: item?.openInNewTab ?? false,
      isActive: item?.isActive ?? true,
    },
  });

  const onSubmit = handleSubmit(async (values) => {
    try {
      const result = isEdit && item
        ? await updateMenuItemAction(item.id, values)
        : await createMenuItemAction(values);
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      toast.success(result.message);
      router.refresh();
      onDone?.();
      if (!isEdit) {
        // Limpia el formulario de alta para añadir varios ítems seguidos.
        (document.getElementById(`menu-item-form-${menuId}`) as HTMLFormElement | null)?.reset();
      }
    } catch {
      toast.error("No fue posible guardar el ítem. Inténtalo de nuevo.");
    }
  });

  return (
    <form
      id={`menu-item-form-${menuId}${item ? `-${item.id}` : ""}`}
      onSubmit={onSubmit}
      noValidate
      className="grid gap-3 rounded-md border border-border bg-card p-3 sm:grid-cols-2"
    >
      <FormField id={`item-label-${item?.id ?? menuId}`} label="Etiqueta" required error={errors.label?.message}>
        <Input {...register("label")} placeholder="Calculadoras" />
      </FormField>
      <FormField
        id={`item-url-${item?.id ?? menuId}`}
        label="URL interna"
        description="Empieza por «/» (por ejemplo /calculadoras)."
        required
        error={errors.url?.message}
      >
        <Input {...register("url")} placeholder="/calculadoras" />
      </FormField>
      <FormField id={`item-parent-${item?.id ?? menuId}`} label="Depende de" error={errors.parentId?.message}>
        <select
          id={`item-parent-${item?.id ?? menuId}`}
          className="flex h-11 w-full rounded-md border border-input bg-card px-3 py-2 text-body shadow-soft outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
          {...register("parentId")}
        >
          <option value="">Nivel principal</option>
          {parentOptions
            .filter((option) => option.id !== item?.id)
            .map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
        </select>
      </FormField>
      <FormField id={`item-icon-${item?.id ?? menuId}`} label="Icono (opcional)" error={errors.icon?.message}>
        <Input {...register("icon")} placeholder="Calculator" />
      </FormField>

      <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
        <div className="flex items-center gap-2">
          <Controller
            control={control}
            name="openInNewTab"
            render={({ field }) => (
              <Checkbox
                id={`item-new-tab-${item?.id ?? menuId}`}
                checked={field.value}
                onCheckedChange={(value) => field.onChange(value === true)}
              />
            )}
          />
          <Label htmlFor={`item-new-tab-${item?.id ?? menuId}`}>
            Abrir en pestaña nueva
          </Label>
        </div>
        <div className="flex items-center gap-2">
          <Controller
            control={control}
            name="isActive"
            render={({ field }) => (
              <Checkbox
                id={`item-active-${item?.id ?? menuId}`}
                checked={field.value}
                onCheckedChange={(value) => field.onChange(value === true)}
              />
            )}
          />
          <Label htmlFor={`item-active-${item?.id ?? menuId}`}>Visible</Label>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <Button type="submit" size="sm" disabled={isSubmitting}>
            {isSubmitting ? "Guardando…" : isEdit ? "Guardar ítem" : "Añadir ítem"}
          </Button>
          {onDone ? (
            <Button type="button" size="sm" variant="ghost" onClick={onDone}>
              Cancelar
            </Button>
          ) : null}
        </div>
      </div>
    </form>
  );
}
