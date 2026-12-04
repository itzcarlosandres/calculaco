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
  createRedirectAction,
  updateRedirectAction,
} from "@/features/admin/redirects/actions";
import {
  redirectFormSchema,
  type RedirectFormValues,
} from "@/features/admin/redirects/schemas";

/**
 * Formulario de redirección 301/302.
 *
 * Valida en cliente la forma de las rutas (interna, con `/` inicial) y el
 * servidor vuelve a normalizar y comprobar duplicados antes de guardar.
 */
export function RedirectForm({
  mode,
  redirectId,
  initialValues,
  onDone,
}: {
  mode: "create" | "edit";
  redirectId?: string;
  initialValues: RedirectFormValues;
  onDone?: () => void;
}) {
  const router = useRouter();

  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RedirectFormValues>({
    resolver: zodResolver(redirectFormSchema),
    defaultValues: initialValues,
  });

  const onSubmit = handleSubmit(async (values) => {
    try {
      const result =
        mode === "create"
          ? await createRedirectAction(values)
          : await updateRedirectAction(redirectId ?? "", values);
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      toast.success(result.message);
      router.refresh();
      onDone?.();
    } catch {
      toast.error("No fue posible guardar la redirección.");
    }
  });

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_11rem_auto]"
    >
      <FormField
        id={`redirect-from-${redirectId ?? "new"}`}
        label="Ruta de origen"
        description="Debe empezar por «/», sin dominio ni query."
        required
        error={errors.fromPath?.message}
      >
        <Input
          {...register("fromPath")}
          placeholder="/calculadoras/vieja"
          autoComplete="off"
        />
      </FormField>
      <FormField
        id={`redirect-to-${redirectId ?? "new"}`}
        label="Destino"
        description="Ruta interna. Las URLs externas no se permiten."
        required
        error={errors.toPath?.message}
      >
        <Input
          {...register("toPath")}
          placeholder="/calculadoras/nueva"
          autoComplete="off"
        />
      </FormField>
      <FormField
        id={`redirect-type-${redirectId ?? "new"}`}
        label="Tipo"
        error={errors.type?.message}
      >
        <select
          id={`redirect-type-${redirectId ?? "new"}`}
          className="flex h-11 w-full rounded-md border border-input bg-card px-3 py-2 text-body shadow-soft outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
          {...register("type")}
        >
          <option value="PERMANENT_301">301 · Permanente</option>
          <option value="TEMPORARY_302">302 · Temporal</option>
        </select>
      </FormField>
      <div className="flex items-end gap-3 pb-1">
        <div className="flex items-center gap-2">
          <Controller
            control={control}
            name="isActive"
            render={({ field }) => (
              <Checkbox
                id={`redirect-active-${redirectId ?? "new"}`}
                checked={field.value}
                onCheckedChange={(value) => field.onChange(value === true)}
              />
            )}
          />
          <Label htmlFor={`redirect-active-${redirectId ?? "new"}`}>Activa</Label>
        </div>
        <Button type="submit" size="sm" disabled={isSubmitting}>
          {isSubmitting
            ? "Guardando…"
            : mode === "create"
              ? "Crear"
              : "Guardar"}
        </Button>
      </div>
    </form>
  );
}
