import type { Metadata } from "next";
import Link from "next/link";
import { FileText, ImageOff, Search } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { AdminPageHeader } from "@/features/admin/components/page-header";
import { EmptyState } from "@/features/admin/components/empty-state";
import { PaginationBar } from "@/features/admin/components/pagination-bar";
import { MediaUploadForm } from "@/features/admin/media/components/media-upload-form";
import { MediaMetadataForm } from "@/features/admin/media/components/media-metadata-form";
import { formatBytes } from "@/features/admin/format";
import { parseFilterParam, parsePageParam } from "@/features/admin/lib/validation";
import { forbidden, requirePermission } from "@/lib/auth/session";
import { formatInstant } from "@/lib/format";
import { listMedia } from "@/services/media";

/**
 * `/admin/multimedia` — biblioteca multimedia.
 *
 * Subida real (Server Action + FormData) con validación de MIME, tamaño y `alt`
 * obligatorio; almacenamiento en `storage/media` y servido por
 * `/api/media/[...path]` con caché inmutable y redimensionado opcional.
 */

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Multimedia",
  description: "Biblioteca de imágenes y documentos del sitio.",
  robots: { index: false, follow: false },
};

const PAGE_SIZE = 24;

export default async function AdminMediaPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requirePermission("media.manage");
  if (!user) {
    await forbidden("media.manage");
    return null;
  }

  const params = await searchParams;
  const q = parseFilterParam(params.q);
  const typeRaw = parseFilterParam(params.tipo, 20);
  const tipo = typeRaw === "image" || typeRaw === "document" ? typeRaw : undefined;
  const page = parsePageParam(params.page);

  const { rows, total } = await listMedia({ q, mime: tipo, page, pageSize: PAGE_SIZE });

  return (
    <div className="grid gap-6">
      <AdminPageHeader
        eyebrow="Contenido"
        title="Biblioteca multimedia"
        description="Imágenes y PDF del sitio. Los archivos viven fuera de la carpeta pública y se sirven por un Route Handler con caché inmutable."
      />

      <div className="grid gap-6 lg:grid-cols-[24rem_minmax(0,1fr)]">
        <MediaUploadForm />

        <form
          method="get"
          className="grid gap-3 self-start rounded-xl border border-border bg-card p-4 shadow-soft sm:grid-cols-[1fr_12rem_auto]"
          aria-label="Buscar en la biblioteca"
        >
          <div className="grid gap-1.5">
            <label htmlFor="media-q" className="text-caption font-medium text-muted-foreground">
              Buscar
            </label>
            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                id="media-q"
                type="search"
                name="q"
                defaultValue={q}
                placeholder="Nombre, alt o pie de foto"
                className="pl-9"
              />
            </div>
          </div>
          <div className="grid gap-1.5">
            <label htmlFor="media-tipo" className="text-caption font-medium text-muted-foreground">
              Tipo
            </label>
            <select
              id="media-tipo"
              name="tipo"
              defaultValue={tipo ?? ""}
              className="flex h-11 w-full rounded-md border border-input bg-card px-3 py-2 text-body shadow-soft outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
            >
              <option value="">Todos</option>
              <option value="image">Imágenes</option>
              <option value="document">Documentos</option>
            </select>
          </div>
          <div className="flex items-end gap-2">
            <Button type="submit" size="sm">
              Filtrar
            </Button>
            {q !== "" || tipo ? (
              <Button type="button" size="sm" variant="ghost" asChild>
                <Link href="/admin/multimedia">Limpiar</Link>
              </Button>
            ) : null}
          </div>
          <p className="text-small text-muted-foreground sm:col-span-3" aria-live="polite">
            {total === 0 ? "Sin archivos" : `${total} archivo(s) en la biblioteca`}
          </p>
        </form>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon={ImageOff}
          title="La biblioteca está vacía"
          description="Sube la primera imagen para usarla como imagen destacada de un artículo o dentro del contenido."
        />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map((item) => {
            const isImage = item.mimeType.startsWith("image/");
            return (
              <li key={item.id}>
                <Card className="h-full gap-4 py-4">
                  <CardHeader className="px-4">
                    <CardTitle className="truncate text-small" title={item.originalName}>
                      {item.originalName}
                    </CardTitle>
                    <p className="text-caption text-muted-foreground">
                      {formatBytes(item.sizeBytes)}
                      {item.width && item.height
                        ? ` · ${item.width}×${item.height} px`
                        : ""}
                      {" · "}
                      {formatInstant(item.createdAt)}
                    </p>
                  </CardHeader>
                  <CardContent className="grid gap-3 px-4">
                    {isImage ? (
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block overflow-hidden rounded-md border border-border focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={item.url}
                          alt={item.altText ?? item.originalName}
                          className="h-36 w-full object-cover"
                          loading="lazy"
                        />
                      </a>
                    ) : (
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex h-36 items-center justify-center gap-2 rounded-md border border-border bg-muted/40 text-small text-muted-foreground hover:bg-muted"
                      >
                        <FileText aria-hidden="true" className="size-5" />
                        Abrir PDF
                      </a>
                    )}

                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="outline">
                        {item.mimeType === "application/pdf" ? "PDF" : item.mimeType.replace("image/", "").toUpperCase()}
                      </Badge>
                      {item._count.articles > 0 ? (
                        <Badge variant="info">
                          {item._count.articles} uso(s) como destacada
                        </Badge>
                      ) : (
                        <Badge variant="secondary">Sin uso destacado</Badge>
                      )}
                      <span className="text-caption text-muted-foreground">
                        sha256 {item.checksum.slice(0, 12)}…
                      </span>
                    </div>

                    <details className="rounded-md border border-border p-2">
                      <summary className="cursor-pointer text-small font-medium">
                        Editar metadatos y borrar
                      </summary>
                      <div className="mt-2">
                        <MediaMetadataForm
                          id={item.id}
                          altText={item.altText}
                          caption={item.caption}
                          credit={item.credit}
                          isImage={isImage}
                        />
                      </div>
                    </details>
                  </CardContent>
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      <PaginationBar
        basePath="/admin/multimedia"
        page={page}
        pageSize={PAGE_SIZE}
        total={total}
        filters={{ q, tipo }}
      />
    </div>
  );
}
