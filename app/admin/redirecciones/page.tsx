import type { Metadata } from "next";
import Link from "next/link";
import { Route, Search } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { RedirectActions } from "@/features/admin/redirects/components/redirect-actions";
import { RedirectForm } from "@/features/admin/redirects/components/redirect-form";
import { formatNumber } from "@/lib/format";
import { formatInstant } from "@/lib/format";
import { parseFilterParam, parsePageParam } from "@/features/admin/lib/validation";
import { forbidden, requirePermission } from "@/lib/auth/session";
import { listRedirects, REDIRECT_TYPE_LABELS } from "@/services/redirect";

/**
 * `/admin/redirecciones` — reglas 301/302 del sitio.
 *
 * `proxy.ts` las aplica en cada petición a rutas públicas; el contador `hits`
 * se muestra para saber qué enlaces siguen recibiendo tráfico. Se exige ruta
 * interna tanto en origen como en destino (no es un open redirect).
 */

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Redirecciones",
  description: "Reglas de redirección 301 y 302 del sitio.",
  robots: { index: false, follow: false },
};

const PAGE_SIZE = 25;

const selectClassName =
  "flex h-11 w-full rounded-md border border-input bg-card px-3 py-2 text-body text-foreground shadow-soft outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50";

export default async function AdminRedirectsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requirePermission("redirect.manage");
  if (!user) {
    await forbidden("redirect.manage");
    return null;
  }

  const params = await searchParams;
  const q = parseFilterParam(params.q);
  const activeOnly = params.activas === "1";
  const page = parsePageParam(params.page);

  const { rows, total } = await listRedirects({
    q,
    activeOnly,
    page,
    pageSize: PAGE_SIZE,
  });

  return (
    <div className="grid gap-6">
      <AdminPageHeader
        eyebrow="Crecimiento"
        title="Redirecciones"
        description="Conserva el tráfico de URLs antiguas. Solo se admiten destinos internos: este panel no crea redirecciones hacia otros dominios."
      />

      <Card>
        <CardHeader>
          <CardTitle>Nueva redirección</CardTitle>
        </CardHeader>
        <CardContent>
          <RedirectForm
            mode="create"
            initialValues={{
              fromPath: "",
              toPath: "",
              type: "PERMANENT_301",
              isActive: true,
            }}
          />
        </CardContent>
      </Card>

      <form
        method="get"
        className="flex flex-wrap items-end gap-3 rounded-xl border border-border bg-card p-4 shadow-soft"
        aria-label="Filtros de redirecciones"
      >
        <div className="grid min-w-64 flex-1 gap-1.5">
          <label htmlFor="redirect-q" className="text-caption font-medium text-muted-foreground">
            Buscar
          </label>
          <div className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              id="redirect-q"
              type="search"
              name="q"
              defaultValue={q}
              placeholder="Origen o destino"
              className="pl-9"
            />
          </div>
        </div>
        <div className="grid gap-1.5">
          <label htmlFor="redirect-activas" className="text-caption font-medium text-muted-foreground">
            Estado
          </label>
          <select
            id="redirect-activas"
            name="activas"
            defaultValue={activeOnly ? "1" : ""}
            className={selectClassName}
          >
            <option value="">Todas</option>
            <option value="1">Solo activas</option>
          </select>
        </div>
        <Button type="submit" size="sm">
          Filtrar
        </Button>
        {q !== "" || activeOnly ? (
          <Button type="button" size="sm" variant="ghost" asChild>
            <Link href="/admin/redirecciones">Limpiar</Link>
          </Button>
        ) : null}
        <p className="text-small text-muted-foreground" aria-live="polite">
          {total === 0 ? "Sin redirecciones" : `${formatNumber(total)} redirección(es)`}
        </p>
      </form>

      {rows.length === 0 ? (
        <EmptyState
          icon={Route}
          title={q !== "" || activeOnly ? "Ninguna redirección coincide" : "Todavía no hay redirecciones"}
          description="Cuando muevas o renombres una calculadora o una página, crea aquí la regla para no perder visitas ni posiciones."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-soft">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Origen → destino</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead className="text-right">Impactos</TableHead>
                <TableHead>Creada</TableHead>
                <TableHead className="text-right">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((redirect) => (
                <TableRow key={redirect.id}>
                  <TableCell className="max-w-96">
                    <p className="truncate text-small font-medium text-foreground">
                      {redirect.fromPath}
                    </p>
                    <p className="truncate text-caption text-muted-foreground">
                      → {redirect.toPath}
                    </p>
                    <details className="mt-1">
                      <summary className="cursor-pointer text-caption text-muted-foreground">
                        Editar regla
                      </summary>
                      <div className="mt-2">
                        <RedirectForm
                          mode="edit"
                          redirectId={redirect.id}
                          initialValues={{
                            fromPath: redirect.fromPath,
                            toPath: redirect.toPath,
                            type: redirect.type,
                            isActive: redirect.isActive,
                          }}
                        />
                      </div>
                    </details>
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline">{REDIRECT_TYPE_LABELS[redirect.type]}</Badge>
                  </TableCell>
                  <TableCell>
                    {redirect.isActive ? (
                      <Badge variant="success">Activa</Badge>
                    ) : (
                      <Badge variant="secondary">Inactiva</Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-right text-small tabular-nums text-muted-foreground">
                    {formatNumber(redirect.hits)}
                  </TableCell>
                  <TableCell className="text-small text-muted-foreground">
                    {formatInstant(redirect.createdAt)}
                  </TableCell>
                  <TableCell>
                    <RedirectActions
                      redirectId={redirect.id}
                      isActive={redirect.isActive}
                      fromPath={redirect.fromPath}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <PaginationBar
        basePath="/admin/redirecciones"
        page={page}
        pageSize={PAGE_SIZE}
        total={total}
        filters={{ q, activas: activeOnly ? "1" : undefined }}
      />
    </div>
  );
}
