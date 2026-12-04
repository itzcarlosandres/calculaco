import type { Metadata } from "next";
import Link from "next/link";
import { Inbox, Search } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { AdminPageHeader } from "@/features/admin/components/page-header";
import { EmptyState } from "@/features/admin/components/empty-state";
import { PaginationBar } from "@/features/admin/components/pagination-bar";
import {
  CONTACT_STATUS_VALUES,
  CONTACT_TYPE_VALUES,
  contactStatusLabel,
  contactStatusTone,
  contactTypeLabel,
} from "@/features/admin/comments/lib/labels";
import { parseFilterParam, parsePageParam } from "@/features/admin/lib/validation";
import { forbidden, requirePermission } from "@/lib/auth/session";
import { formatNumber, formatInstant } from "@/lib/format";
import {
  getContactMessageCounts,
  listContactMessages,
} from "@/services/comment";

/**
 * `/admin/comentarios` — bandeja de contacto, sugerencias y reportes.
 *
 * No se envía correo: el estado y la nota de gestión son el registro interno de
 * la atención. La nota vive en `AuditLog` y se ve en el detalle del mensaje.
 */

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Comentarios y sugerencias",
  description: "Mensajes recibidos desde el formulario público.",
  robots: { index: false, follow: false },
};

const PAGE_SIZE = 20;

const selectClassName =
  "flex h-11 w-full rounded-md border border-input bg-card px-3 py-2 text-body text-foreground shadow-soft outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50";

export default async function AdminCommentsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requirePermission("comment.manage");
  if (!user) {
    await forbidden("comment.manage");
    return null;
  }

  const params = await searchParams;
  const q = parseFilterParam(params.q);
  const status = parseFilterParam(params.estado, 20);
  const type = parseFilterParam(params.tipo, 20);
  const page = parsePageParam(params.page);

  const [{ rows, total }, counts] = await Promise.all([
    listContactMessages({ q, status, type, page, pageSize: PAGE_SIZE }),
    getContactMessageCounts(),
  ]);

  const hasFilters = q !== "" || status !== "" || type !== "";

  return (
    <div className="grid gap-6">
      <AdminPageHeader
        eyebrow="Contenido"
        title="Comentarios y sugerencias"
        description="Mensajes del formulario público. Aquí se clasifican y se deja constancia de la gestión; el envío de correo no está configurado."
      />

      <div className="flex flex-wrap gap-2" aria-label="Resumen por estado">
        {CONTACT_STATUS_VALUES.map((value) => (
          <Badge key={value} variant={contactStatusTone(value)} className="px-3 py-1.5">
            {contactStatusLabel(value)}: {formatNumber(counts[value] ?? 0)}
          </Badge>
        ))}
      </div>

      <form
        method="get"
        className="grid gap-3 rounded-xl border border-border bg-card p-4 shadow-soft sm:grid-cols-2 lg:grid-cols-5"
        aria-label="Filtros de comentarios"
      >
        <div className="grid gap-1.5 sm:col-span-2">
          <label htmlFor="comentarios-q" className="text-caption font-medium text-muted-foreground">
            Buscar
          </label>
          <div className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              id="comentarios-q"
              type="search"
              name="q"
              defaultValue={q}
              placeholder="Nombre, correo, asunto o mensaje"
              className="pl-9"
            />
          </div>
        </div>

        <div className="grid gap-1.5">
          <label htmlFor="comentarios-tipo" className="text-caption font-medium text-muted-foreground">
            Tipo
          </label>
          <select
            id="comentarios-tipo"
            name="tipo"
            defaultValue={type}
            className={selectClassName}
          >
            <option value="">Todos</option>
            {CONTACT_TYPE_VALUES.map((value) => (
              <option key={value} value={value}>
                {contactTypeLabel(value)}
              </option>
            ))}
          </select>
        </div>

        <div className="grid gap-1.5">
          <label htmlFor="comentarios-estado" className="text-caption font-medium text-muted-foreground">
            Estado
          </label>
          <select
            id="comentarios-estado"
            name="estado"
            defaultValue={status}
            className={selectClassName}
          >
            <option value="">Todos</option>
            {CONTACT_STATUS_VALUES.map((value) => (
              <option key={value} value={value}>
                {contactStatusLabel(value)}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-end gap-2">
          <Button type="submit" size="sm">
            Filtrar
          </Button>
          {hasFilters ? (
            <Button type="button" size="sm" variant="ghost" asChild>
              <Link href="/admin/comentarios">Limpiar</Link>
            </Button>
          ) : null}
        </div>
        <p className="text-small text-muted-foreground sm:col-span-2 lg:col-span-5" aria-live="polite">
          {total === 0 ? "Sin mensajes" : `${formatNumber(total)} mensaje(s)`}
        </p>
      </form>

      {rows.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title={hasFilters ? "Ningún mensaje coincide" : "No hay mensajes todavía"}
          description={
            hasFilters
              ? "Ajusta los filtros para ver el resto de la bandeja."
              : "Los mensajes que lleguen por el formulario de contacto aparecerán aquí."
          }
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-soft">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Remitente</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead>Asunto</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead>Recibido</TableHead>
                <TableHead className="text-right">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((message) => (
                <TableRow key={message.id}>
                  <TableCell>
                    <Link
                      href={`/admin/comentarios/${message.id}`}
                      className="font-medium text-foreground underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {message.name}
                    </Link>
                    <p className="truncate text-caption text-muted-foreground">
                      {message.email}
                    </p>
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline">{contactTypeLabel(message.type)}</Badge>
                  </TableCell>
                  <TableCell className="max-w-64">
                    <p className="truncate text-small text-foreground">
                      {message.subject ?? "(sin asunto)"}
                    </p>
                    <p className="truncate text-caption text-muted-foreground">
                      {message.message}
                    </p>
                  </TableCell>
                  <TableCell>
                    <Badge variant={contactStatusTone(message.status)}>
                      {contactStatusLabel(message.status)}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-small text-muted-foreground">
                    {formatInstant(message.createdAt)}
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-end">
                      <Button size="sm" variant="outline" asChild>
                        <Link href={`/admin/comentarios/${message.id}`}>Abrir</Link>
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <PaginationBar
        basePath="/admin/comentarios"
        page={page}
        pageSize={PAGE_SIZE}
        total={total}
        filters={{ q, estado: status, tipo: type }}
      />
    </div>
  );
}
