"use client";

import { useActionState } from "react";
import Link from "next/link";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { submitContactAction } from "@/features/public/actions/contact";
import type { ContactFormState } from "@/services/public/contact.service";

/**
 * Formulario de contacto real (Server Action + useActionState).
 *
 * - Funciona con envío nativo del formulario (mejora progresiva).
 * - Honeypot `empresa` fuera de pantalla y sin foco: los humanos no lo ven.
 * - Muestra errores por campo con `aria-invalid` / `aria-describedby`.
 * - Los mensajes se guardan en `ContactMessage`; ver
 *   `services/public/contact.service.ts` (el envío de correo requiere SMTP).
 */

const initialState: ContactFormState = { status: "idle" };

const contactTypes = [
  { value: "CONTACT", label: "Consulta general" },
  { value: "SUGGESTION", label: "Sugerencia de herramienta o contenido" },
  { value: "ERROR_REPORT", label: "Reporte de error en un cálculo" },
  { value: "DATA_CORRECTION", label: "Solicitud de corrección de datos" },
] as const;

const selectClassName =
  "flex h-11 w-full rounded-md border border-input bg-card px-3 py-2 text-body text-foreground shadow-soft outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-2 aria-invalid:ring-destructive/25";

export function ContactForm() {
  const [state, formAction, pending] = useActionState(
    submitContactAction,
    initialState,
  );

  if (state.status === "success") {
    return (
      <div className="space-y-4">
        <Alert variant="success">
          <AlertTitle>Mensaje recibido</AlertTitle>
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
        <p className="text-small text-muted-foreground">
          Para enviar otro mensaje, recarga esta página. También puedes seguir
          explorando las herramientas mientras respondemos.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link href="/calculadoras" className="link text-small">
            Ver calculadoras
          </Link>
          <Link href="/blog" className="link text-small">
            Leer el blog
          </Link>
        </div>
      </div>
    );
  }

  const errors = state.fieldErrors;

  return (
    <form action={formAction} noValidate className="grid gap-5">
      {state.status === "error" && state.message ? (
        <Alert variant="destructive">
          <AlertTitle>No se pudo enviar el mensaje</AlertTitle>
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-5 sm:grid-cols-2">
        <FormField
          id="contacto-nombre"
          label="Nombre"
          required
          error={errors?.nombre}
        >
          <Input
            name="nombre"
            autoComplete="name"
            defaultValue={state.values?.nombre}
            placeholder="Tu nombre"
          />
        </FormField>

        <FormField
          id="contacto-email"
          label="Correo electrónico"
          required
          description="Solo lo usamos para responderte."
          error={errors?.email}
        >
          <Input
            name="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            defaultValue={state.values?.email}
            placeholder="nombre@dominio.com"
          />
        </FormField>
      </div>

      <FormField
        id="contacto-tipo"
        label="Tipo de mensaje"
        required
        error={errors?.tipo}
      >
        <select
          name="tipo"
          className={selectClassName}
          defaultValue={state.values?.tipo ?? "CONTACT"}
        >
          {contactTypes.map((type) => (
            <option key={type.value} value={type.value}>
              {type.label}
            </option>
          ))}
        </select>
      </FormField>

      <FormField
        id="contacto-asunto"
        label="Asunto (opcional)"
        error={errors?.asunto}
      >
        <Input
          name="asunto"
          maxLength={160}
          defaultValue={state.values?.asunto}
          placeholder="Calculadora o artículo relacionado"
        />
      </FormField>

      <FormField
        id="contacto-mensaje"
        label="Mensaje"
        required
        description="Incluye la calculadora o el artículo, el resultado esperado, el obtenido y la fuente si reportas un error."
        error={errors?.mensaje}
      >
        <Textarea
          name="mensaje"
          rows={6}
          maxLength={5000}
          defaultValue={state.values?.mensaje}
          placeholder="Cuéntanos qué necesitas con el mayor detalle posible…"
        />
      </FormField>

      {/* Honeypot: invisible y sin foco; un humano nunca lo rellena. */}
      <div aria-hidden="true" className="sr-only">
        <label htmlFor="contacto-empresa">Empresa</label>
        <input
          id="contacto-empresa"
          name="empresa"
          type="text"
          tabIndex={-1}
          autoComplete="off"
        />
      </div>

      <div>
        <label
          htmlFor="contacto-acepta"
          className="flex items-start gap-3 text-small text-muted-foreground"
        >
          <input
            id="contacto-acepta"
            name="acepta"
            type="checkbox"
            value="si"
            required
            aria-invalid={errors?.acepta ? true : undefined}
            aria-describedby={errors?.acepta ? "contacto-acepta-error" : undefined}
            className="mt-0.5 size-5 shrink-0 rounded border-input accent-primary"
          />
          <span>
            Autorizo el tratamiento de mis datos para recibir respuesta, según la{" "}
            <Link href="/paginas/privacidad" className="link">
              política de privacidad
            </Link>
            .
          </span>
        </label>
        {errors?.acepta ? (
          <p
            id="contacto-acepta-error"
            role="alert"
            className="mt-1 text-small font-medium text-destructive"
          >
            {errors.acepta}
          </p>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? "Enviando…" : "Enviar mensaje"}
        </Button>
        <p className="text-caption text-muted-foreground">
          Los campos marcados con <span aria-hidden="true">*</span> son
          obligatorios.
        </p>
      </div>
    </form>
  );
}
