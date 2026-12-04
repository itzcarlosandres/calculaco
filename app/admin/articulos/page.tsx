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
import { ArticleActions, PublishScheduledButton } from "@/features/admin/articles/components/article-actions";
import { articleStatusLabel } from "@/features/admin/format";
import { ARTICLE_STATUS_VALUES } from "@/features/admin/articles/lib/status";
import { parseFilterParam, parsePageParam } from "@/features/admin/lib/validation";
import { forbidden, requirePermission } from "@/lib/auth/session";
import { formatInstant } from "@/lib/format";
import { hasPermission } from "@/lib/permissions";
import { getArticleListOptions, listArticles } from "@/services/article";

/**
 * `/admin/articulos` — listado editorial con filtros por `searchParams`.
 *
 * Los filtros viven en la URL (compartibles y recargables) y la paginación
 * conserva el resto de parámetros. Cada fila ofrece acciones reales según los
 * permisos efectivos del usuario.
 */

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Artículos",
  description: "Gestión de artículos del blog y las guías.",
  robots: { index: false, follow: false },
};

const PAGE_SIZE = 20;

const selectClassName =
  "flex h-11 w-full rounded-md border border-input bg-card px-3 py-2 text-body text-foreground shadow-soft outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50";

export default async function AdminArticlesPage({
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
  const status = parseFilterParam(params.estado, 30);
  const categoryId = parseFilterParam(params.categoria, 40);
  const authorId = parseFilterParam(params.autor, 40);
  const page = parsePageParam(params.page);

  const [{ rows, total }, options] = await Promise.all([
    listArticles({
      filters: { q, status, categoryId, authorId },
      page,
      pageSize: PAGE_SIZE,
    }),
    getArticleListOptions(),
  ]);

  const permissions = user.permissions;
  const canCreate = hasPermission(permissions, "article.create");
  const canUpdate = hasPermission(permissions, "article.update");
  const canPublish = hasPermission(permissions, "article.publish");
  const canApprove = hasPermission(permissions, "article.approve");
  const canDelete = hasPermission(permissions, "article.delete");
  const isSuperAdmin = user.roles.includes("SUPERADMIN");
  const hasFilters = q !== "" || status !== "" || categoryId !== "" || authorId !== "";

  return (
    <div className="grid gap-6">
      <AdminPageHeader
        eyebrow="Contenido"
        title="Artículos"
        description="Blog y guías del sitio. Cada guardado crea una revisión y queda auditado."
        actions={
          <>
            {canPublish ? <PublishScheduledButton /> : null}
            <Button variant="outline" asChild>
              <Link href="/admin/articulos/papelera">Papelera</Link>
            </Button>
            {canCreate ? (
              <Button asChild>
                <Link href="/admin/articulos/nuevo">
                  <Plus aria-hidden="true" className="size-4" />
                  Nuevo artículo
                </Link>
              </Button>
            ) : null}
          </>
        }
      />

      <form
        method="get"
        className="grid gap-3 rounded-xl border border-border bg-card p-4 shadow-soft sm:grid-cols-2 lg:grid-cols-5"
        aria-label="Filtros del listado de artículos"
      >
        <div className="grid gap-1.5 sm:col-span-2">
          <label htmlFor="filtro-q" className="text-caption font-medium text-muted-foreground">
            Buscar
          </label>
          <div className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              id="filtro-q"
              type="search"
              name="q"
              defaultValue={q}
              placeholder="Título, slug o extracto"
              className="pl-9"
            />
          </div>
        </div>

        <div className="grid gap-1.5">
          <label htmlFor="filtro-estado" className="text-caption font-medium text-muted-foreground">
            Estado
          </label>
          <select id="filtro-estado" name="estado" defaultValue={status} className={selectClassName}>
            <option value="">Todos</option>
            {ARTICLE_STATUS_VALUES.map((value) => (
              <option key={value} value={value}>
                {articleStatusLabel(value).label}
              </option>
            ))}
          </select>
        </div>

        <div className="grid gap-1.5">
          <label htmlFor="filtro-categoria" className="text-caption font-medium text-muted-foreground">
            Categoría
          </label>
          <select
            id="filtro-categoria"
            name="categoria"
            defaultValue={categoryId}
            className={selectClassName}
          >
            <option value="">Todas</option>
            {options.categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </div>

        <div className="grid gap-1.5">
          <label htmlFor="filtro-autor" className="text-caption font-medium text-muted-foreground">
            Autor
          </label>
          <select id="filtro-autor" name="autor" defaultValue={authorId} className={selectClassName}>
            <option value="">Todos</option>
            {options.authors.map((author) => (
              <option key={author.id} value={author.id}>
                {author.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:col-span-2 lg:col-span-5">
          <Button type="submit" size="sm">
            Aplicar filtros
          </Button>
          {hasFilters ? (
            <Button type="button" size="sm" variant="ghost" asChild>
              <Link href="/admin/articulos">Limpiar</Link>
            </Button>
          ) : null}
          <p className="text-small text-muted-foreground" aria-live="polite">
            {total === 0
              ? "Sin resultados"
              : `${total} artículo(s)${hasFilters ? " con los filtros actuales" : ""}`}
          </p>
        </div>
      </form>

      {rows.length === 0 ? (
        <EmptyState
          icon={FileText}
          title={hasFilters ? "Ningún artículo coincide" : "Todavía no hay artículos"}
          description={
            hasFilters
              ? "Ajusta los filtros o limpia la búsqueda para ver todo el contenido editorial."
              : "Crea el primer artículo para que el blog empiece a tener contenido propio."
          }
          action={
            canCreate ? (
              <Button asChild>
                <Link href="/admin/articulos/nuevo">
                  <Plus aria-hidden="true" className="size-4" />
                  Nuevo artículo
                </Link>
              </Button>
            ) : null
          }
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-soft">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Título</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead>Categoría</TableHead>
                <TableHead>Autor</TableHead>
                <TableHead>Actualizado</TableHead>
                <TableHead className="text-right">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((article) => {
                const statusInfo = articleStatusLabel(article.status);
                return (
                  <TableRow key={article.id}>
                    <TableCell className="max-w-80">
                      <Link
                        href={`/admin/articulos/${article.id}`}
                        className="font-medium text-foreground underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        {article.title}
                      </Link>
                      <p className="truncate text-caption text-muted-foreground">
                        /blog/{article.slug}
                      </p>
                    </TableCell>
                    <TableCell>
                      <StatusBadge label={statusInfo.label} tone={statusInfo.tone} />
                      {article.scheduledAt ? (
                        <p className="mt-1 text-caption text-muted-foreground">
                          Programado: {formatInstant(article.scheduledAt)}
                        </p>
                      ) : null}
                    </TableCell>
                    <TableCell>
                      {article.category ? (
                        <Badge variant="secondary">{article.category.name}</Badge>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="text-small text-muted-foreground">
                      {article.author.name}
                    </TableCell>
                    <TableCell className="text-small text-muted-foreground">
                      {formatInstant(article.updatedAt)}
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end">
                        <ArticleActions
                          articleId={article.id}
                          status={article.status}
                          canUpdate={canUpdate}
                          canPublish={canPublish}
                          canApprove={canApprove}
                          canDelete={canDelete}
                          isSuperAdmin={isSuperAdmin}
                          inTrash={false}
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
        basePath="/admin/articulos"
        page={page}
        pageSize={PAGE_SIZE}
        total={total}
        filters={{ q, estado: status, categoria: categoryId, autor: authorId }}
      />

      <p className="text-caption text-muted-foreground">
        Las imágenes destacadas se sirven desde la biblioteca multimedia con caché
        inmutable. Los artículos programados se publican con la acción «Publicar
        programados vencidos» (la misma función puede invocarse desde el worker).
      </p>
    </div>
  );
}
