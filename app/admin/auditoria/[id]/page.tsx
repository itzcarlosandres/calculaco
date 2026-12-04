import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { AdminPageHeader } from "@/features/admin/components/page-header";
import { formatAuditJson } from "@/features/admin/audit/redact";
import { getAdminAuditLog } from "@/features/admin/audit/queries";
import { requireAdminPermission } from "@/features/admin/lib/guard";
import { formatInstant } from "@/lib/format";

export const metadata: Metadata = {
  title: "Detalle de auditoría",
};

type PageProps = {
  params: Promise<{ id: string }>;
};

function JsonBlock({ label, value }: { label: string; value: unknown }) {
  return (
    <div className="grid gap-2">
      <h3 className="text-small font-semibold text-foreground">{label}</h3>
      <pre className="max-h-96 overflow-auto rounded-md border border-border bg-muted/50 p-3 text-caption whitespace-pre-wrap break-words">
        {formatAuditJson(value)}
      </pre>
    </div>
  );
}

export default async function AuditDetailPage({ params }: PageProps) {
  await requireAdminPermission("audit.view");
  const { id } = await params;
  const log = await getAdminAuditLog(id);
  if (!log) notFound();

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Detalle del evento"
        eyebrow="Auditoría"
        description={
          <>
            {log.action} · {formatInstant(log.createdAt)} · recurso{" "}
            {log.resourceType}
            {log.resourceId ? ` (${log.resourceId})` : ""}.
          </>
        }
        actions={
          <Button asChild variant="outline">
            <Link href="/admin/auditoria">Volver al listado</Link>
          </Button>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-h4">Contexto</CardTitle>
          <CardDescription>
            Los datos personales sensibles se guardan hasheados (IP y agente de
            usuario); nunca se muestran contraseñas, tokens ni secretos.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-3 sm:grid-cols-2">
            <div>
              <dt className="text-caption text-muted-foreground uppercase">Actor</dt>
              <dd className="text-small">
                {log.actorName ?? "—"}
                {log.actorEmail ? (
                  <span className="block text-muted-foreground">{log.actorEmail}</span>
                ) : null}
              </dd>
            </div>
            <div>
              <dt className="text-caption text-muted-foreground uppercase">Acción</dt>
              <dd className="font-mono text-small">{log.action}</dd>
            </div>
            <div>
              <dt className="text-caption text-muted-foreground uppercase">Recurso</dt>
              <dd className="text-small">
                {log.resourceType}
                {log.resourceId ? ` · ${log.resourceId}` : ""}
              </dd>
            </div>
            <div>
              <dt className="text-caption text-muted-foreground uppercase">Fecha</dt>
              <dd className="text-small">{formatInstant(log.createdAt)}</dd>
            </div>
            <div>
              <dt className="text-caption text-muted-foreground uppercase">IP (hash)</dt>
              <dd className="font-mono text-caption break-all">
                {log.ipHash ?? "—"}
              </dd>
            </div>
            <div>
              <dt className="text-caption text-muted-foreground uppercase">
                Agente de usuario
              </dt>
              <dd className="text-caption break-words">{log.userAgent ?? "—"}</dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-h4">Antes</CardTitle>
            <CardDescription>
              Estado previo del recurso (solo en actualizaciones).
            </CardDescription>
          </CardHeader>
          <CardContent>
            <JsonBlock label="JSON anterior" value={log.before} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-h4">Después</CardTitle>
            <CardDescription>
              Estado resultante o datos del evento registrado.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <JsonBlock label="JSON nuevo" value={log.after} />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
