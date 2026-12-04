"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Copy } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createUserAction } from "@/features/admin/users/actions";
import {
  createUserSchema,
  emptyCreateUserValues,
  type CreateUserValues,
} from "@/features/admin/users/schemas";

export type RoleOption = { key: string; name: string; description?: string | null };

export function CreateUserForm({ roleOptions }: { roleOptions: RoleOption[] }) {
  const router = useRouter();
  const [globalError, setGlobalError] = React.useState<string | null>(null);
  const [temporaryPassword, setTemporaryPassword] = React.useState<string | null>(null);
  const [createdEmail, setCreatedEmail] = React.useState<string | null>(null);
  const [copied, setCopied] = React.useState(false);
  const [pending, startTransition] = React.useTransition();

  const form = useForm<CreateUserValues>({
    resolver: zodResolver(createUserSchema),
    defaultValues: emptyCreateUserValues(),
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
      const result = await createUserAction(values);
      if (!result.ok) {
        setGlobalError(result.message);
        if (result.fieldErrors) {
          for (const [key, messages] of Object.entries(result.fieldErrors)) {
            if (key === "_form") continue;
            setError(key as keyof CreateUserValues, {
              type: "server",
              message: messages[0] ?? "Valor inválido.",
            });
          }
        }
        toast.error(result.message);
        return;
      }

      setTemporaryPassword(result.data.temporaryPassword);
      setCreatedEmail(values.email);
      toast.success(result.message);
      router.refresh();
    });
  });

  async function copyPassword() {
    if (!temporaryPassword) return;
    try {
      await navigator.clipboard.writeText(temporaryPassword);
      setCopied(true);
      toast.success("Contraseña copiada al portapapeles.");
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      toast.error("No se pudo copiar. Selecciona el texto manualmente.");
    }
  }

  if (temporaryPassword) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-h4">Usuario creado</CardTitle>
          <CardDescription>
            Entrega estas credenciales a <strong>{createdEmail}</strong>. La
            contraseña temporal no se volverá a mostrar.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Alert variant="warning">
            <AlertTitle>Contraseña temporal (se muestra una sola vez)</AlertTitle>
            <AlertDescription>
              <span className="mt-2 flex flex-wrap items-center gap-2">
                <code className="rounded-md border border-border bg-muted px-3 py-2 font-mono text-body">
                  {temporaryPassword}
                </code>
                <Button type="button" variant="outline" size="sm" onClick={copyPassword}>
                  <Copy aria-hidden="true" className="size-4" />
                  {copied ? "Copiada" : "Copiar"}
                </Button>
              </span>
              <span className="mt-2 block">
                Al iniciar sesión, el usuario deberá cambiarla. Guarda el valor
                ahora: no queda almacenado en claro en ninguna parte.
              </span>
            </AlertDescription>
          </Alert>
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={() => router.push("/admin/usuarios")}>
              Volver al listado
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setTemporaryPassword(null);
                form.reset(emptyCreateUserValues());
              }}
            >
              Crear otro usuario
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-6" noValidate>
      {globalError ? (
        <Alert variant="destructive">
          <AlertTitle>No se pudo crear el usuario</AlertTitle>
          <AlertDescription>{globalError}</AlertDescription>
        </Alert>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-h4">Datos del usuario</CardTitle>
          <CardDescription>
            Se generará una contraseña temporal segura que se muestra una sola vez.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <FormField id="name" label="Nombre" required error={errors.name?.message}>
            <Input {...register("name")} autoComplete="off" />
          </FormField>

          <FormField id="email" label="Correo electrónico" required error={errors.email?.message}>
            <Input type="email" {...register("email")} autoComplete="off" />
          </FormField>

          <div className="grid gap-2 sm:col-span-2">
            <Label>Roles</Label>
            <Controller
              control={control}
              name="roles"
              render={({ field, fieldState }) => (
                <div className="grid gap-2">
                  <ul className="grid gap-2 sm:grid-cols-2">
                    {roleOptions.map((role) => {
                      const id = `role-${role.key}`;
                      const checked = field.value.includes(
                        role.key as CreateUserValues["roles"][number],
                      );
                      return (
                        <li key={role.key} className="flex items-start gap-2">
                          <Checkbox
                            id={id}
                            checked={checked}
                            onCheckedChange={(value) => {
                              const key = role.key as CreateUserValues["roles"][number];
                              if (value === true) {
                                field.onChange([...field.value, key]);
                              } else {
                                field.onChange(field.value.filter((item) => item !== key));
                              }
                            }}
                          />
                          <Label htmlFor={id} className="grid font-normal">
                            <span>{role.name}</span>
                            {role.description ? (
                              <span className="text-caption text-muted-foreground">
                                {role.description}
                              </span>
                            ) : null}
                          </Label>
                        </li>
                      );
                    })}
                  </ul>
                  {fieldState.error ? (
                    <p role="alert" className="text-small font-medium text-destructive">
                      {fieldState.error.message}
                    </p>
                  ) : null}
                </div>
              )}
            />
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="ghost" onClick={() => router.push("/admin/usuarios")}>
          Cancelar
        </Button>
        <Button type="submit" disabled={disabled}>
          {disabled ? "Creando…" : "Crear usuario"}
        </Button>
      </div>
    </form>
  );
}
