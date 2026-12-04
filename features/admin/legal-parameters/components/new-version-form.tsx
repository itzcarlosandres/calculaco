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
import { Textarea } from "@/components/ui/textarea";
import { createLegalParameterVersionAction } from "@/features/admin/legal-parameters/actions";
import {
  emptyLegalParameterVersionValues,
  legalParameterStatusLabels,
  legalParameterVersionSchema,
  paramUnitLabels,
  type LegalParameterVersionValues,
} from "@/features/admin/legal-parameters/schemas";

export type NewVersionFormProps = {
  parameterKey: string;
  parameterLabel: string;
  unit: string;
  /** Versión vigente actual, para mostrar el contexto del reemplazo. */
  currentSummary: string | null;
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

export function NewLegalParameterVersionForm({
  parameterKey,
  parameterLabel,
  unit,
  currentSummary,
}: NewVersionFormProps) {
  const router = useRouter();
  const [globalError, setGlobalError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();

  const form = useForm<LegalParameterVersionValues>({
    resolver: zodResolver(legalParameterVersionSchema),
    defaultValues: emptyLegalParameterVersionValues(),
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
      const result = await createLegalParameterVersionAction(parameterKey, values);
      if (!result.ok) {
        setGlobalError(result.message);
        if (result.fieldErrors) {
          for (const [key, messages] of Object.entries(result.fieldErrors)) {
            if (key === "_form") continue;
            setError(key as keyof LegalParameterVersionValues, {
              type: "server",
              message: messages[0] ?? "Valor inválido.",
            });
          }
        }
        toast.error(result.message);
        return;
      }

      toast.success(result.message);
      form.reset(emptyLegalParameterVersionValues());
      router.refresh();
    });
  });

  return (
    <form onSubmit={onSubmit} className="space-y-6" noValidate>
      <Card>
        <CardHeader>
          <CardTitle className="text-h4">Nueva versión</CardTitle>
          <CardDescription>
            Registra un valor nuevo para <strong>{parameterLabel}</strong> (
            {paramUnitLabels[unit] ?? unit}). Si existe una versión vigente sin
            fecha de fin, se cerrará automáticamente en la fecha de inicio que
            indiques.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          {currentSummary ? (
            <Alert variant="info" className="sm:col-span-2">
              <AlertTitle>Versión vigente hoy</AlertTitle>
              <AlertDescription>{currentSummary}</AlertDescription>
            </Alert>
          ) : null}

          {globalError ? (
            <Alert variant="destructive" className="sm:col-span-2">
              <AlertTitle>No se pudo registrar</AlertTitle>
              <AlertDescription>{globalError}</AlertDescription>
            </Alert>
          ) : null}

          <FormField
            id="value"
            label={`Valor numérico (${paramUnitLabels[unit] ?? unit})`}
            description="Déjalo vacío si el parámetro es de texto o aún no se conoce. Usa punto como separador decimal."
            error={errors.value?.message}
          >
            <Input inputMode="decimal" {...register("value")} placeholder="1423500" />
          </FormField>

          <FormField
            id="textValue"
            label="Valor de texto"
            description="Solo para parámetros de tipo texto o fecha."
            error={errors.textValue?.message}
          >
            <Input {...register("textValue")} />
          </FormField>

          <Controller
            control={control}
            name="status"
            render={({ field, fieldState }) => (
              <SelectField
                id="status"
                label="Estado de verificación"
                error={fieldState.error?.message}
                description="VERIFIED exige fuente y fecha de verificación."
              >
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger id="status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="VERIFIED">
                      {legalParameterStatusLabels.VERIFIED}
                    </SelectItem>
                    <SelectItem value="PENDING_REVIEW">
                      {legalParameterStatusLabels.PENDING_REVIEW}
                    </SelectItem>
                    <SelectItem value="DEPRECATED">
                      {legalParameterStatusLabels.DEPRECATED}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </SelectField>
            )}
          />

          <FormField
            id="validFrom"
            label="Vigente desde"
            required
            description="Fecha civil de inicio de la vigencia (AAAA-MM-DD)."
            error={errors.validFrom?.message}
          >
            <Input type="date" {...register("validFrom")} />
          </FormField>

          <FormField
            id="validTo"
            label="Vigente hasta"
            description="Opcional. Exclusivo: el día indicado ya no aplica esta versión."
            error={errors.validTo?.message}
          >
            <Input type="date" {...register("validTo")} />
          </FormField>

          <FormField
            id="verifiedAt"
            label="Fecha de verificación"
            description="Obligatoria cuando el estado es VERIFIED."
            error={errors.verifiedAt?.message}
          >
            <Input type="date" {...register("verifiedAt")} />
          </FormField>

          <FormField
            id="sourceName"
            label="Fuente"
            description="Entidad que publica el dato (DIAN, DANE, Banco de la República…)."
            error={errors.sourceName?.message}
          >
            <Input {...register("sourceName")} />
          </FormField>

          <FormField
            id="sourceUrl"
            label="URL de la fuente"
            description="Enlace directo al documento o página oficial."
            error={errors.sourceUrl?.message}
          >
            <Input type="url" {...register("sourceUrl")} placeholder="https://" />
          </FormField>

          <FormField
            id="normativeRef"
            label="Referencia normativa"
            description="Decreto, ley o resolución que fija el valor."
            error={errors.normativeRef?.message}
          >
            <Input {...register("normativeRef")} placeholder="Decreto 3000 de 2025" />
          </FormField>

          <FormField
            id="changeNote"
            label="Nota del cambio"
            required
            description="Explica por qué cambia el valor; queda en la auditoría."
            error={errors.changeNote?.message}
            className="sm:col-span-2"
          >
            <Textarea rows={2} {...register("changeNote")} />
          </FormField>
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button type="submit" disabled={disabled}>
          {disabled ? "Registrando…" : "Registrar versión"}
        </Button>
      </div>
    </form>
  );
}
