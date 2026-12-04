import type { Metadata } from "next";
import Link from "next/link";
import { Search, Trash2 } from "lucide-react";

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
import { ArticleActions } from "@/features/admin/articles/components/article-actions";
import { articleStatusLabel } from "@/features/admin/format";
import { parseFilterParam, parsePageParam } from "@/features/admin/lib/validation";
import { forbidden, requirePermission } from "@/lib/auth/session";
import { formatInstant } from "@/lib/format";
import { hasPermission } from "@/lib/permissions";
import { listArticles } from "@/services/article";

/**
 * `/admin/articulos/papelera` — borrado lógico.
 *
 * Los artículos se conservan con `deletedAt` para no perder historial ni romper
 * enlaces. Restaurar devuelve el artículo como borrador. La purga definitiva
 * solo está disponible para SUPERADMIN y se confirma en un diálogo.
 */

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Papelera de artículos",
  robots: { index: false, follow: false },
};

const PAGE_SIZE = 20;

export default async function ArticleTrashPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requirePermission("article.view");
  if (!user) {
    await forbidden("article.view");
    return null;
  }

  const params = await searchParams;
  const q = parseFilterParam(params.q);
  const page = parsePageParam(params.page);

  const { rows, total } = await listArticles({
    filters: { q, onlyDeleted: true },
    page,
    pageSize: PAGE_SIZE,
  });

  const canDelete = hasPermission(user.permissions, "article.delete");
  const canPublish = hasPermission(user.permissions, "article.publish");
  const canApprove = hasPermission(user.permissions, "article.approve");
  const isSuperAdmin = user.roles.includes("SUPERADMIN");

  return (
    <div className="grid gap-6">
      <AdminPageHeader
        eyebrow="Contenido · Artículos"
        title="Papelera"
        description="Artículos eliminados lógicamente. Nada se borra de forma definitiva sin un superadministrador."
        actions={
          <Button variant="outline" asChild>
            <Link href="/admin/articulos">Volver a artículos</Link>
          </Button>
        }
      />

      <form
        method="get"
        className="flex flex-wrap items-end gap-3 rounded-xl border border-border bg-card p-4 shadow-soft"
        aria-label="Buscar en la papelera"
      >
        <div className="grid min-w-64 flex-1 gap-1.5">
          <label htmlFor="papelera-q" className="text-caption font-medium text-muted-foreground">
            Buscar
          </label>
          <div className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              id="papelera-q"
              type="search"
              name="q"
              defaultValue={q}
              placeholder="Título, slug o extracto"
              className="pl-9"
            />
          </div>
        </div>
        <Button type="submit" size="sm">
          Buscar
        </Button>
        {q !== "" ? (
          <Button type="button" size="sm" variant="ghost" asChild>
            <Link href="/admin/articulos/papelera">Limpiar</Link>
          </Button>
        ) : null}
        <p className="text-small text-muted-foreground" aria-live="polite">
          {total === 0 ? "Sin artículos en la papelera" : `${total} artículo(s)`}
        </p>
      </form>

      {rows.length === 0 ? (
        <EmptyState
          icon={Trash2}
          title="La papelera está vacía"
          description="Los artículos que muevas a la papelera aparecerán aquí para restaurarlos o purgarlos."
          action={
            <Button variant="outline" asChild>
              <Link href="/admin/articulos">Ver artículos</Link>
            </Button>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-soft">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Título</TableHead>
                <TableHead>Estado previo</TableHead>
                <TableHead>Eliminado</TableHead>
                <TableHead className="text-right">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((article) => {
                const statusInfo = articleStatusLabel(article.status);
                return (
                  <TableRow key={article.id}>
                    <TableCell className="max-w-80">
                      <p className="font-medium text-foreground">{article.title}</p>
                      <p className="truncate text-caption text-muted-foreground">
                        /blog/{article.slug}
                      </p>
                    </TableCell>
                    <TableCell>
                      <StatusBadge label={statusInfo.label} tone={statusInfo.tone} />
                    </TableCell>
                    <TableCell className="text-small text-muted-foreground">
                      {article.deletedAt ? formatInstant(article.deletedAt) : "—"}
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end">
                        <ArticleActions
                          articleId={article.id}
                          status={article.status}
                          canUpdate={false}
                          canPublish={canPublish}
                          canApprove={canApprove}
                          canDelete={canDelete}
                          isSuperAdmin={isSuperAdmin}
                          inTrash
                          previewHref={`/admin/articulos/${article.id}/preview`}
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
        basePath="/admin/articulos/papelera"
        page={page}
        pageSize={PAGE_SIZE}
        total={total}
        filters={{ q }}
      />
    </div>
  );
}
