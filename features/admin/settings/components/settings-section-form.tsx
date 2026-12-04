"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useActionState } from "react";
import { Save } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import {
  initialSettingsFormState,
  saveSettingsSectionAction,
} from "@/features/admin/settings/actions";
import {
  getSettingsSectionMeta,
  type SettingsField,
} from "@/features/admin/settings/fields";
import type { SettingsSection } from "@/features/admin/settings/schemas";

export type SettingsSectionFormProps = {
  section: SettingsSection;
  defaults: Record<string, string | boolean>;
};

function fieldIds(name: string) {
  return {
    id: `setting-${name}`,
    descriptionId: `setting-${name}-description`,
    errorId: `setting-${name}-error`,
  };
}

function FieldError({ name, error }: { name: string; error?: string }) {
  if (!error) return null;
  return (
    <p
      id={fieldIds(name).errorId}
      role="alert"
      className="text-small font-medium text-destructive"
    >
      {error}
    </p>
  );
}

function Description({ field }: { field: SettingsField }) {
  if (!field.description) return null;
  return (
    <p id={fieldIds(field.name).descriptionId} className="text-small text-muted-foreground">
      {field.description}
    </p>
  );
}

export function SettingsSectionForm({ section, defaults }: SettingsSectionFormProps) {
  const meta = getSettingsSectionMeta(section);
  const router = useRouter();
  const [state, formAction, pending] = useActionState(
    saveSettingsSectionAction,
    initialSettingsFormState,
  );
  const lastSuccess = React.useRef<string | null>(null);

  React.useEffect(() => {
    if (state.status !== "success" || !state.savedAt) return;
    if (lastSuccess.current === state.savedAt) return;
    lastSuccess.current = state.savedAt;
    router.refresh();
  }, [state.status, state.savedAt, router]);

  return (
    <form action={formAction} className="space-y-5" noValidate>
      <input type="hidden" name="section" value={section} />

      {state.status === "success" && state.message ? (
        <Alert variant="success">
          <AlertTitle>Guardado</AlertTitle>
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      ) : null}

      {state.status === "error" && state.message ? (
        <Alert variant="destructive">
          <AlertTitle>No se pudo guardar</AlertTitle>
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      ) : null}

      {meta.warning ? (
        <Alert variant="warning">
          <AlertTitle>Autorización requerida</AlertTitle>
          <AlertDescription>{meta.warning}</AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-5">
        {meta.fields.map((field) => {
          const ids = fieldIds(field.name);
          const error = state.fieldErrors?.[field.name]?.[0];
          const describedBy = [field.description ? ids.descriptionId : undefined, error ? ids.errorId : undefined]
            .filter(Boolean)
            .join(" ");

          if (field.kind === "switch") {
            const checked = defaults[field.name] === true;
            return (
              <div key={field.name} className="grid gap-2">
                <div className="flex items-start gap-3">
                  <Checkbox
                    id={ids.id}
                    name={field.name}
                    value="true"
                    defaultChecked={checked}
                    aria-describedby={describedBy || undefined}
                    aria-invalid={Boolean(error)}
                  />
                  <div className="grid gap-1">
                    <Label htmlFor={ids.id}>{field.label}</Label>
                    <Description field={field} />
                    <FieldError name={field.name} error={error} />
                  </div>
                </div>
              </div>
            );
          }

          if (field.kind === "select") {
            return (
              <div key={field.name} className="grid gap-2">
                <Label htmlFor={ids.id}>{field.label}</Label>
                <Select
                  name={field.name}
                  defaultValue={String(defaults[field.name] ?? field.options?.[0]?.value ?? "")}
                >
                  <SelectTrigger
                    id={ids.id}
                    aria-describedby={describedBy || undefined}
                    aria-invalid={Boolean(error)}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {field.options?.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Description field={field} />
                <FieldError name={field.name} error={error} />
              </div>
            );
          }

          if (field.kind === "textarea") {
            return (
              <div key={field.name} className="grid gap-2">
                <Label htmlFor={ids.id}>{field.label}</Label>
                <Textarea
                  id={ids.id}
                  name={field.name}
                  rows={field.rows ?? 4}
                  defaultValue={String(defaults[field.name] ?? "")}
                  placeholder={field.placeholder}
                  aria-describedby={describedBy || undefined}
                  aria-invalid={Boolean(error)}
                />
                <Description field={field} />
                <FieldError name={field.name} error={error} />
              </div>
            );
          }

          return (
            <div key={field.name} className="grid gap-2">
              <Label htmlFor={ids.id}>{field.label}</Label>
              <Input
                id={ids.id}
                name={field.name}
                type={field.kind === "email" ? "email" : field.kind === "url" ? "url" : "text"}
                defaultValue={String(defaults[field.name] ?? "")}
                placeholder={field.placeholder}
                aria-describedby={describedBy || undefined}
                aria-invalid={Boolean(error)}
              />
              <Description field={field} />
              <FieldError name={field.name} error={error} />
            </div>
          );
        })}
      </div>

      {meta.note ? (
        <p className="text-small text-muted-foreground">{meta.note}</p>
      ) : null}

      <div className="flex justify-end">
        <Button type="submit" disabled={pending}>
          <Save aria-hidden="true" className="size-4" />
          {pending ? "Guardando…" : "Guardar sección"}
        </Button>
      </div>
    </form>
  );
}
