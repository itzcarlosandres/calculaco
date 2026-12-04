"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import { toast } from "sonner";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Textarea } from "@/components/ui/textarea";
import { updateContactStatusAction } from "@/features/admin/comments/actions";
import {
  CONTACT_STATUS_VALUES,
  contactStatusHint,
  contactStatusLabel,
} from "@/features/admin/comments/lib/labels";

/**
 * Cambio de estado de un mensaje con nota de gestión.
 *
 * La nota se guarda en `AuditLog` (el esquema no tiene columna de notas), así
 * que el detalle muestra el historial de decisiones. No se envía correo: la
 * respuesta al ciudadano se hace fuera del sistema hasta que exista SMTP.
 */
export function CommentStatusForm({
  messageId,
  currentStatus,
}: {
  messageId: string;
  currentStatus: string;
}) {
  const router = useRouter();
  const [status, setStatus] = React.useState(currentStatus);
  const [note, setNote] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();

  const onSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      try {
        const result = await updateContactStatusAction({
          id: messageId,
          status: status as (typeof CONTACT_STATUS_VALUES)[number],
          note,
        });
        if (result.ok) {
          toast.success(result.message);
          setNote("");
          router.refresh();
        } else {
          setError(result.message);
          toast.error(result.message);
        }
      } catch {
        const message = "No fue posible actualizar el mensaje.";
        setError(message);
        toast.error(message);
      }
    });
  };

  return (
    <form onSubmit={onSubmit} className="grid gap-3" noValidate>
      <FormField
        id="comentario-estado"
        label="Estado"
        description={contactStatusHint(status)}
      >
        <select
          id="comentario-estado"
          value={status}
          onChange={(event) => setStatus(event.target.value)}
          className="flex h-11 w-full rounded-md border border-input bg-card px-3 py-2 text-body shadow-soft outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          {CONTACT_STATUS_VALUES.map((value) => (
            <option key={value} value={value}>
              {contactStatusLabel(value)}
            </option>
          ))}
        </select>
      </FormField>

      <FormField
        id="comentario-nota"
        label="Nota de gestión"
        description="Queda en la auditoría junto al cambio de estado (máx. 500)."
      >
        <Textarea
          id="comentario-nota"
          value={note}
          onChange={(event) => setNote(event.target.value)}
          maxLength={500}
          className="min-h-24"
          placeholder="Se respondió por correo, se corrigió el cálculo, etc."
        />
      </FormField>

      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <div className="flex items-center gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Guardando…" : "Guardar gestión"}
        </Button>
        <p className="text-caption text-muted-foreground">
          No se envía correo automático desde el panel.
        </p>
      </div>
    </form>
  );
}
