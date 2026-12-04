import type { Metadata } from "next";
import Link from "next/link";
import { ScrollText } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
  listAdminAuditLogs,
  listAuditFilterOptions,
} from "@/features/admin/audit/queries";
import { requireAdminPermission } from "@/features/admin/lib/guard";
import { parseFilterParam, parsePageParam } from "@/features/admin/lib/validation";
import { formatNumber, formatInstant } from "@/lib/format";

export const metadata: Metadata = {
  title: "Auditoría",
};

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function AdminAuditPage({ searchParams }: PageProps) {
  await requireAdminPermission("audit.view");
  const params = await searchParams;

  const actionFilter = parseFilterParam(params.accion, 120);
  const resourceFilter = parseFilterParam(params.recurso, 120);

  const filters = {
    action: actionFilter === "todas" ? "" : actionFilter,
    resourceType: resourceFilter === "todos" ? "" : resourceFilter,
    actor: parseFilterParam(params.actor, 160),
    from: parseFilterParam(params.desde, 10),
    to: parseFilterParam(params.hasta, 10),
    page: parsePageParam(params.page),
  };

  const [result, options] = await Promise.all([
    listAdminAuditLogs(filters),
    listAuditFilterOptions(),
  ]);

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Auditoría"
        eyebrow="Sistema"
        description={
          <>
            {formatNumber(result.total)} evento(s) registrados. Cada mutación del
            panel, cambio de parámetros y evento de autenticación queda aquí con su
            actor, fecha y detalle antes/después. Los secretos se enmascaran.
          </>
        }
      />

      <Card>
        <CardContent className="pt-6">
          <form
            action="/admin/auditoria"
            method="get"
            className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6 xl:items-end"
          >
            <div className="grid gap-2">
              <Label htmlFor="filtro-accion">Acción</Label>
              <Select name="accion" defaultValue={filters.action || "todas"}>
                <SelectTrigger id="filtro-accion" aria-label="Filtrar por acción">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="todas">Todas</SelectItem>
                  {options.actions.map((action) => (
                    <SelectItem key={action} value={action}>
                      {action}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="filtro-recurso">Recurso</Label>
              <Select name="recurso" defaultValue={filters.resourceType || "todos"}>
                <SelectTrigger id="filtro-recurso" aria-label="Filtrar por recurso">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todos</SelectItem>
                  {options.resourceTypes.map((resource) => (
                    <SelectItem key={resource} value={resource}>
                      {resource}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="filtro-actor">Actor</Label>
              <Input
                id="filtro-actor"
                name="actor"
                type="search"
                defaultValue={filters.actor}
                placeholder="Correo o nombre"
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="filtro-desde">Desde</Label>
              <Input id="filtro-desde" name="desde" type="date" defaultValue={filters.from} />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="filtro-hasta">Hasta</Label>
              <Input id="filtro-hasta" name="hasta" type="date" defaultValue={filters.to} />
            </div>

            <div className="flex gap-2">
              <Button type="submit">Filtrar</Button>
              <Button asChild variant="ghost">
                <Link href="/admin/auditoria">Limpiar</Link>
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {result.rows.length === 0 ? (
        <EmptyState
          title="No hay eventos con estos filtros"
          description="La auditoría registra mutaciones del panel y eventos de autenticación. Ajusta los filtros o realiza una acción para ver registros."
          icon={ScrollText}
        />
      ) : (
        <Card>
          <CardContent className="pt-6">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">Fecha</TableHead>
                  <TableHead scope="col">Actor</TableHead>
                  <TableHead scope="col">Acción</TableHead>
                  <TableHead scope="col">Recurso</TableHead>
                  <TableHead scope="col" className="text-right">
                    Detalle
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {result.rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="whitespace-nowrap text-small">
                      {formatInstant(row.createdAt)}
                    </TableCell>
                    <TableCell className="text-small">
                      {row.actorName ?? row.actorEmail ?? "Sistema"}
                    </TableCell>
                    <TableCell className="font-mono text-caption">{row.action}</TableCell>
                    <TableCell className="text-small">
                      {row.resourceType}
                      {row.resourceId ? (
                        <span className="text-muted-foreground">
                          {" "}
                          · {row.resourceId.slice(0, 16)}
                        </span>
                      ) : null}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button asChild variant="outline" size="sm">
                        <Link href={`/admin/auditoria/${row.id}`}>Ver</Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>

            <PaginationBar
              basePath="/admin/auditoria"
              page={result.page}
              pageSize={result.pageSize}
              total={result.total}
              filters={{
                accion: filters.action || undefined,
                recurso: filters.resourceType || undefined,
                actor: filters.actor || undefined,
                desde: filters.from || undefined,
                hasta: filters.to || undefined,
              }}
            />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
