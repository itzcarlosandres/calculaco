import type { Metadata } from "next";
import Link from "next/link";
import { FileText, Plus, Search } from "lucide-react";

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
import { StatusBadge } from "@/features/admin/components/status-badge";
import { PageActions } from "@/features/admin/pages/components/page-actions";
import { pageStatusLabel } from "@/features/admin/format";
import { parseFilterParam, parsePageParam } from "@/features/admin/lib/validation";
import { forbidden, requirePermission } from "@/lib/auth/session";
import { formatInstant } from "@/lib/format";
import { listPages } from "@/services/page";

/**
 * `/admin/paginas` — páginas institucionales y legales.
 *
 * Las páginas del sistema (`isSystem`) están protegidas: solo se edita su
 * contenido y SEO, nunca se eliminan desde el panel.
 */

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Páginas",
  description: "Páginas institucionales y legales del sitio.",
  robots: { index: false, follow: false },
};

const PAGE_SIZE = 20;

const selectClassName =
  "flex h-11 w-full rounded-md border border-input bg-card px-3 py-2 text-body text-foreground shadow-soft outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50";

export default async function AdminPagesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requirePermission("page.manage");
  if (!user) {
    await forbidden("page.manage");
    return null;
  }

  const params = await searchParams;
  const q = parseFilterParam(params.q);
  const status = parseFilterParam(params.estado, 20);
  const includeDeleted = params.papelera === "1";
  const page = parsePageParam(params.page);

  const { rows, total } = await listPages({
    q,
    status,
    includeDeleted,
    page,
    pageSize: PAGE_SIZE,
  });

  const hasFilters = q !== "" || status !== "" || includeDeleted;

  return (
    <div className="grid gap-6">
      <AdminPageHeader
        eyebrow="Contenido"
        title="Páginas"
        description="Políticas, avisos legales y páginas institucionales. Las páginas del sistema no se pueden eliminar."
        actions={
          <>
            <Button variant="outline" asChild>
              <Link href={includeDeleted ? "/admin/paginas" : "/admin/paginas?papelera=1"}>
                {includeDeleted ? "Ver activas" : "Ver papelera"}
              </Link>
            </Button>
            <Button asChild>
              <Link href="/admin/paginas/nueva">
                <Plus aria-hidden="true" className="size-4" />
                Nueva página
              </Link>
            </Button>
          </>
        }
      />

      <form
        method="get"
        className="grid gap-3 rounded-xl border border-border bg-card p-4 shadow-soft sm:grid-cols-2 lg:grid-cols-4"
        aria-label="Filtros del listado de páginas"
      >
        <div className="grid gap-1.5 sm:col-span-2">
          <label htmlFor="paginas-q" className="text-caption font-medium text-muted-foreground">
            Buscar
          </label>
          <div className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              id="paginas-q"
              type="search"
              name="q"
              defaultValue={q}
              placeholder="Título, slug o contenido"
              className="pl-9"
            />
          </div>
        </div>

        <div className="grid gap-1.5">
          <label htmlFor="paginas-estado" className="text-caption font-medium text-muted-foreground">
            Estado
          </label>
          <select
            id="paginas-estado"
            name="estado"
            defaultValue={status}
            className={selectClassName}
          >
            <option value="">Todos</option>
            <option value="DRAFT">{pageStatusLabel("DRAFT").label}</option>
            <option value="PUBLISHED">{pageStatusLabel("PUBLISHED").label}</option>
            <option value="ARCHIVED">{pageStatusLabel("ARCHIVED").label}</option>
          </select>
        </div>

        <div className="flex items-end gap-2">
          <Button type="submit" size="sm">
            Filtrar
          </Button>
          {hasFilters ? (
            <Button type="button" size="sm" variant="ghost" asChild>
              <Link href="/admin/paginas">Limpiar</Link>
            </Button>
          ) : null}
        </div>
        <p className="text-small text-muted-foreground sm:col-span-2 lg:col-span-4" aria-live="polite">
          {total === 0 ? "Sin páginas" : `${total} página(s)`}
          {includeDeleted ? " en la papelera" : ""}
        </p>
      </form>

      {rows.length === 0 ? (
        <EmptyState
          icon={FileText}
          title={includeDeleted ? "La papelera está vacía" : "Todavía no hay páginas"}
          description={
            includeDeleted
              ? "Las páginas eliminadas lógicamente aparecen aquí."
              : "Crea una página para publicar contenido institucional o legal."
          }
          action={
            <Button asChild>
              <Link href="/admin/paginas/nueva">
                <Plus aria-hidden="true" className="size-4" />
                Nueva página
              </Link>
            </Button>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-soft">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Título</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead>Actualizada</TableHead>
                <TableHead className="text-right">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((item) => {
                const statusInfo = pageStatusLabel(item.status);
                return (
                  <TableRow key={item.id}>
                    <TableCell className="max-w-80">
                      <Link
                        href={`/admin/paginas/${item.id}`}
                        className="font-medium text-foreground underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        {item.title}
                      </Link>
                      <p className="truncate text-caption text-muted-foreground">
                        /paginas/{item.slug}
                      </p>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <StatusBadge label={statusInfo.label} tone={statusInfo.tone} />
                        {item.noindex ? <Badge variant="warning">noindex</Badge> : null}
                        {item.deletedAt ? <Badge variant="destructive">Papelera</Badge> : null}
                      </div>
                    </TableCell>
                    <TableCell>
                      {item.isSystem ? (
                        <Badge variant="outline">Del sistema</Badge>
                      ) : (
                        <Badge variant="secondary">Administrable</Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-small text-muted-foreground">
                      {formatInstant(item.updatedAt)}
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-2">
                        <Button size="sm" variant="outline" asChild>
                          <Link href={`/admin/paginas/${item.id}`}>Editar</Link>
                        </Button>
                        <PageActions
                          pageId={item.id}
                          isSystem={item.isSystem}
                          inTrash={Boolean(item.deletedAt)}
                        />
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      <PaginationBar
        basePath="/admin/paginas"
        page={page}
        pageSize={PAGE_SIZE}
        total={total}
        filters={{ q, estado: status, papelera: includeDeleted ? "1" : undefined }}
      />
    </div>
  );
}
