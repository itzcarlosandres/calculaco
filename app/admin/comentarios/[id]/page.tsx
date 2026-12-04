import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AdminPageHeader } from "@/features/admin/components/page-header";
import { CommentStatusForm } from "@/features/admin/comments/components/comment-status-form";
import {
  contactStatusLabel,
  contactStatusTone,
  contactTypeLabel,
} from "@/features/admin/comments/lib/labels";
import { forbidden, requirePermission } from "@/lib/auth/session";
import { formatInstant } from "@/lib/format";
import {
  getContactMessage,
  getContactMessageTrail,
} from "@/services/comment";

/**
 * `/admin/comentarios/[id]` — detalle y gestión de un mensaje.
 *
 * Muestra el mensaje completo, la clasificación y el historial de gestión
 * (notas guardadas en `AuditLog`). No hay envío de correo desde el panel.
 */

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Detalle del mensaje",
  robots: { index: false, follow: false },
};

export default async function CommentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requirePermission("comment.manage");
  if (!user) {
    await forbidden("comment.manage");
    return null;
  }

  const { id } = await params;
  const message = await getContactMessage(id);
  if (!message) notFound();

  const trail = await getContactMessageTrail(id);

  return (
    <div className="grid gap-6">
      <AdminPageHeader
        eyebrow="Contenido · Comentarios"
        title={message.subject ?? `Mensaje de ${message.name}`}
        description={
          <span className="inline-flex flex-wrap items-center gap-2">
            <Badge variant="outline">{contactTypeLabel(message.type)}</Badge>
            <Badge variant={contactStatusTone(message.status)}>
              {contactStatusLabel(message.status)}
            </Badge>
            <span className="text-caption">
              Recibido {formatInstant(message.createdAt)}
            </span>
          </span>
        }
        actions={
          <Button variant="outline" asChild>
            <Link href="/admin/comentarios">Volver a la bandeja</Link>
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <Card>
          <CardHeader>
            <CardTitle>Mensaje</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3">
            <dl className="grid gap-1 text-small">
              <div className="flex flex-wrap gap-2">
                <dt className="text-muted-foreground">Nombre:</dt>
                <dd className="font-medium text-foreground">{message.name}</dd>
              </div>
              <div className="flex flex-wrap gap-2">
                <dt className="text-muted-foreground">Correo:</dt>
                <dd>
                  <a
                    href={`mailto:${message.email}`}
                    className="text-primary underline underline-offset-2"
                  >
                    {message.email}
                  </a>
                </dd>
              </div>
              {message.subject ? (
                <div className="flex flex-wrap gap-2">
                  <dt className="text-muted-foreground">Asunto:</dt>
                  <dd className="text-foreground">{message.subject}</dd>
                </div>
              ) : null}
            </dl>
            <div className="rounded-md border border-border bg-muted/30 p-3">
              <p className="text-body whitespace-pre-wrap text-foreground">
                {message.message}
              </p>
            </div>
            <p className="text-caption text-muted-foreground">
              Recibido {formatInstant(message.createdAt)} · última actualización{" "}
              {formatInstant(message.updatedAt)}
              {message.handledAt
                ? ` · gestionado ${formatInstant(message.handledAt)}`
                : ""}
            </p>
          </CardContent>
        </Card>

        <div className="grid gap-6 self-start">
          <Card>
            <CardHeader>
              <CardTitle>Gestión</CardTitle>
            </CardHeader>
            <CardContent>
              <CommentStatusForm messageId={message.id} currentStatus={message.status} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Historial de gestión</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2">
              {trail.length === 0 ? (
                <p className="text-small text-muted-foreground">
                  Aún no hay cambios de estado registrados para este mensaje.
                </p>
              ) : (
                <ol className="grid gap-2">
                  {trail.map((entry) => {
                    const after = entry.after as
                      | { status?: string; note?: string | null }
                      | null;
                    return (
                      <li
                        key={entry.id}
                        className="rounded-md border border-border p-2 text-small"
                      >
                        <p className="font-medium text-foreground">
                          {contactStatusLabel(after?.status ?? null)}
                        </p>
                        {after?.note ? (
                          <p className="text-muted-foreground">{after.note}</p>
                        ) : null}
                        <p className="text-caption text-muted-foreground">
                          {entry.actorEmail ?? "Sistema"} ·{" "}
                          {formatInstant(entry.createdAt)}
                        </p>
                      </li>
                    );
                  })}
                </ol>
              )}
            </CardContent>
          </Card>

          <Alert variant="info">
            <AlertTitle>Sin envío de correo</AlertTitle>
            <AlertDescription>
              El panel no responde automáticamente. Para contestar, escribe al correo
              del remitente desde un buzón operativo y deja aquí la nota de gestión.
            </AlertDescription>
          </Alert>
        </div>
      </div>
    </div>
  );
}
