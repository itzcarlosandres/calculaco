"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { updateUserRolesAction } from "@/features/admin/users/actions";
import {
  userRolesSchema,
  type UserRolesValues,
} from "@/features/admin/users/schemas";
import type { RoleOption } from "@/features/admin/users/components/create-user-form";

export function UserRolesForm({
  userId,
  roleOptions,
  currentRoles,
  canManageSuperadmin,
  isSelf,
}: {
  userId: string;
  roleOptions: RoleOption[];
  currentRoles: string[];
  canManageSuperadmin: boolean;
  isSelf: boolean;
}) {
  const router = useRouter();
  const [globalError, setGlobalError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();

  const form = useForm<UserRolesValues>({
    resolver: zodResolver(userRolesSchema),
    defaultValues: {
      roles: currentRoles.filter((role): role is UserRolesValues["roles"][number] =>
        roleOptions.some((option) => option.key === role),
      ),
    },
    mode: "onBlur",
  });

  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = form;

  const disabled = pending || isSubmitting;

  const onSubmit = handleSubmit((values) => {
    setGlobalError(null);
    startTransition(async () => {
      const result = await updateUserRolesAction(userId, values);
      if (!result.ok) {
        setGlobalError(result.message);
        toast.error(result.message);
        return;
      }
      toast.success(result.message);
      router.refresh();
    });
  });

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <Card>
        <CardHeader>
          <CardTitle className="text-h4">Roles asignados</CardTitle>
          <CardDescription>
            Los permisos efectivos son la unión de todos los roles. El rol
            Superadministrador solo puede asignarse con permiso de gestión de roles.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {globalError ? (
            <Alert variant="destructive">
              <AlertTitle>No se pudieron actualizar los roles</AlertTitle>
              <AlertDescription>{globalError}</AlertDescription>
            </Alert>
          ) : null}

          <Controller
            control={control}
            name="roles"
            render={({ field, fieldState }) => (
              <div className="grid gap-2">
                <ul className="grid gap-2 sm:grid-cols-2">
                  {roleOptions.map((role) => {
                    const id = `edit-role-${role.key}`;
                    const checked = field.value.includes(
                      role.key as UserRolesValues["roles"][number],
                    );
                    const isSuper = role.key === "SUPERADMIN";
                    const locked = isSuper && !canManageSuperadmin;
                    // Evita que un superadministrador se quite su propio rol y
                    // deje el sistema sin acceso total (el servidor lo rechaza).
                    const selfLock = isSuper && isSelf && checked;
                    return (
                      <li key={role.key} className="flex items-start gap-2">
                        <Checkbox
                          id={id}
                          checked={checked}
                          disabled={locked || selfLock}
                          onCheckedChange={(value) => {
                            const key = role.key as UserRolesValues["roles"][number];
                            if (value === true) {
                              field.onChange([...field.value, key]);
                            } else {
                              field.onChange(field.value.filter((item) => item !== key));
                            }
                          }}
                        />
                        <Label htmlFor={id} className="grid font-normal">
                          <span>{role.name}</span>
                          <span className="text-caption text-muted-foreground">
                            {role.description ?? ""}
                          </span>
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
                {errors.roles?.message ? (
                  <p role="alert" className="text-small font-medium text-destructive">
                    {errors.roles.message}
                  </p>
                ) : null}
              </div>
            )}
          />

          <div className="flex justify-end">
            <Button type="submit" disabled={disabled}>
              {disabled ? "Guardando…" : "Guardar roles"}
            </Button>
          </div>
        </CardContent>
      </Card>
    </form>
  );
}
