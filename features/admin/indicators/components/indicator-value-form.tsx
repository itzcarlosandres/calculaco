"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { createIndicatorValueAction } from "@/features/admin/indicators/actions";
import {
  emptyIndicatorValueValues,
  indicatorValueSchema,
  type IndicatorValueValues,
} from "@/features/admin/indicators/schemas";

export type IndicatorValueFormProps = {
  indicatorKey: string;
  indicatorName: string;
  unit: string;
  sourceName: string;
  sourceUrl: string | null;
};

export function IndicatorValueForm({
  indicatorKey,
  indicatorName,
  unit,
  sourceName,
  sourceUrl,
}: IndicatorValueFormProps) {
  const router = useRouter();
  const [globalError, setGlobalError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();

  const form = useForm<IndicatorValueValues>({
    resolver: zodResolver(indicatorValueSchema),
    defaultValues: emptyIndicatorValueValues(),
    mode: "onBlur",
  });

  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = form;

  const disabled = pending || isSubmitting;

  const onSubmit = handleSubmit((values) => {
    setGlobalError(null);
    startTransition(async () => {
      const result = await createIndicatorValueAction(indicatorKey, values);
      if (!result.ok) {
        setGlobalError(result.message);
        if (result.fieldErrors) {
          for (const [key, messages] of Object.entries(result.fieldErrors)) {
            if (key === "_form") continue;
            setError(key as keyof IndicatorValueValues, {
              type: "server",
              message: messages[0] ?? "Valor inválido.",
            });
          }
        }
        toast.error(result.message);
        return;
      }

      toast.success(result.message);
      reset(emptyIndicatorValueValues());
      router.refresh();
    });
  });

  return (
    <form onSubmit={onSubmit} className="space-y-6" noValidate>
      <Card>
        <CardHeader>
          <CardTitle className="text-h4">Registrar valor</CardTitle>
          <CardDescription>
            Nuevo dato de <strong>{indicatorName}</strong> ({unit}). Fuente
            oficial: {sourceName}
            {sourceUrl ? (
              <>
                {" "}
                ·{" "}
                <a href={sourceUrl} target="_blank" rel="noopener noreferrer" className="link">
                  consultar
                </a>
              </>
            ) : null}
            . Solo se publica un valor cuando se corrobora contra la fuente.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          {globalError ? (
            <Alert variant="destructive" className="sm:col-span-2">
              <AlertTitle>No se pudo registrar</AlertTitle>
              <AlertDescription>{globalError}</AlertDescription>
            </Alert>
          ) : null}

          <FormField id="value" label={`Valor (${unit})`} required error={errors.value?.message}>
            <Input inputMode="decimal" {...register("value")} />
          </FormField>

          <FormField
            id="periodLabel"
            label="Período"
            required
            description="Etiqueta del período publicado: «2026», «noviembre 2026», «semana 48»…"
            error={errors.periodLabel?.message}
          >
            <Input {...register("periodLabel")} />
          </FormField>

          <FormField
            id="validFrom"
            label="Fecha del dato"
            required
            description="Fecha civil a la que corresponde el valor (AAAA-MM-DD)."
            error={errors.validFrom?.message}
          >
            <Input type="date" {...register("validFrom")} />
          </FormField>

          <FormField
            id="verifiedAt"
            label="Fecha de verificación"
            description="Día en que se corroboró contra la fuente oficial."
            error={errors.verifiedAt?.message}
          >
            <Input type="date" {...register("verifiedAt")} />
          </FormField>

          <FormField
            id="sourceUrl"
            label="URL de la fuente"
            description="Opcional: sobrescribe la URL por defecto del indicador."
            error={errors.sourceUrl?.message}
            className="sm:col-span-2"
          >
            <Input type="url" {...register("sourceUrl")} placeholder="https://" />
          </FormField>
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button type="submit" disabled={disabled}>
          {disabled ? "Registrando…" : "Registrar valor"}
        </Button>
      </div>
    </form>
  );
}
