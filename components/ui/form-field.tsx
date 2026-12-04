import * as React from "react";

import { cn } from "@/lib/utils";
import { Label } from "@/components/ui/label";

/**
 * Campo de formulario compuesto: etiqueta visible, ayuda y error asociados al
 * control mediante `aria-describedby` / `aria-invalid`.
 *
 * No usa hooks, por lo que funciona en Server Components. El control hijo debe
 * aceptar las props estándar de un campo (`id`, `aria-describedby`,
 * `aria-invalid`, `required`); `Input`, `Textarea`, `Select` y `Checkbox` las
 * aceptan.
 *
 * ```tsx
 * <FormField id="correo" label="Correo electrónico" error={errores.correo} required>
 *   <Input name="correo" type="email" autoComplete="email" />
 * </FormField>
 * ```
 */
export type FormFieldProps = {
  /** Id del control; debe repetirse en el `name` para mantener consistencia. */
  id: string;
  label: React.ReactNode;
  /** Texto de ayuda siempre visible. */
  description?: React.ReactNode;
  /** Mensaje de error; su presencia marca el control como inválido. */
  error?: React.ReactNode;
  required?: boolean;
  /** Oculta la etiqueta visualmente, pero la mantiene para lectores de pantalla. */
  hideLabel?: boolean;
  className?: string;
  /** Clase aplicada al contenedor de ayuda/error. */
  messageClassName?: string;
  children: React.ReactNode;
};

function FormField({
  id,
  label,
  description,
  error,
  required = false,
  hideLabel = false,
  className,
  messageClassName,
  children,
}: FormFieldProps) {
  const descriptionId = description ? `${id}-description` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy =
    [descriptionId, errorId].filter(Boolean).join(" ") || undefined;

  const control = React.isValidElement(children)
    ? React.cloneElement(children as React.ReactElement<Record<string, unknown>>, {
        id,
        "aria-describedby": describedBy,
        "aria-invalid": error ? true : undefined,
        "aria-required": required || undefined,
        required,
      })
    : children;

  return (
    <div className={cn("grid gap-2", className)}>
      <Label htmlFor={id} className={hideLabel ? "sr-only" : undefined}>
        {label}
        {required ? (
          <span aria-hidden="true" className="text-destructive">
            *
          </span>
        ) : null}
        {required ? <span className="sr-only">(obligatorio)</span> : null}
      </Label>
      {control}
      {description ? (
        <p
          id={descriptionId}
          className={cn("text-small text-muted-foreground", messageClassName)}
        >
          {description}
        </p>
      ) : null}
      {error ? (
        <p
          id={errorId}
          role="alert"
          className={cn(
            "text-small font-medium text-destructive",
            messageClassName,
          )}
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}

/**
 * Grupo de campos con leyenda accesible (`fieldset` + `legend`).
 */
export function FormFieldset({
  legend,
  description,
  className,
  children,
}: {
  legend: React.ReactNode;
  description?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <fieldset className={cn("grid gap-4", className)}>
      <legend className="text-h4 font-semibold text-foreground">
        {legend}
      </legend>
      {description ? (
        <p className="text-small text-muted-foreground">{description}</p>
      ) : null}
      {children}
    </fieldset>
  );
}

export { FormField };
