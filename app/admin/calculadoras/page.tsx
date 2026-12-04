import type { Metadata } from "next";
import Link from "next/link";
import { Calculator, Plus } from "lucide-react";

import { Badge } from "@/components/ui/badge";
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
import { StatusBadge } from "@/features/admin/components/status-badge";
import {
  listAdminCalculators,
  listCalculatorCategoryOptions,
} from "@/features/admin/calculators/queries";
import { calculatorStatusLabel } from "@/features/admin/format";
import { requireAdminPermission, userCan } from "@/features/admin/lib/guard";
import { parseFilterParam, parsePageParam } from "@/features/admin/lib/validation";
import { formatInstant } from "@/lib/format";

export const metadata: Metadata = {
  title: "Calculadoras",
};

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function AdminCalculatorsPage({ searchParams }: PageProps) {
  const user = await requireAdminPermission("calculator.view");
  const params = await searchParams;

  const categoryFilter = parseFilterParam(params.categoria, 40);
  const statusFilter = parseFilterParam(params.estado, 20);

  const filters = {
    search: parseFilterParam(params.q, 120),
    categoryId: categoryFilter === "todas" ? "" : categoryFilter,
    status: statusFilter === "todos" ? "" : statusFilter,
    page: parsePageParam(params.page),
  };

  const [result, categories] = await Promise.all([
    listAdminCalculators(filters),
    listCalculatorCategoryOptions(),
  ]);

  const canCreate = userCan(user, "calculator.create");
  const canUpdate = userCan(user, "calculator.update");

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Calculadoras"
        eyebrow="Catálogo"
        description="Ficha editorial de cada calculadora. El motor de cálculo siempre proviene del registro verificado del proyecto."
        actions={
          canCreate ? (
            <Button asChild>
              <Link href="/admin/calculadoras/nueva">
                <Plus aria-hidden="true" className="size-4" />
                Nueva calculadora
              </Link>
            </Button>
          ) : null
        }
      />

      <Card>
        <CardContent className="pt-6">
          <form
            action="/admin/calculadoras"
            method="get"
            className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:items-end"
          >
            <div className="grid gap-2">
              <Label htmlFor="filtro-q">Buscar</Label>
              <Input
                id="filtro-q"
                name="q"
                type="search"
                defaultValue={filters.search}
                placeholder="Nombre o slug"
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="filtro-categoria">Categoría</Label>
              <Select name="categoria" defaultValue={filters.categoryId || "todas"}>
                <SelectTrigger id="filtro-categoria" aria-label="Filtrar por categoría">
                  <SelectValue placeholder="Todas" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="todas">Todas</SelectItem>
                  {categories.map((category) => (
                    <SelectItem key={category.id} value={category.id}>
                      {category.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="filtro-estado">Estado</Label>
              <Select name="estado" defaultValue={filters.status || "todos"}>
                <SelectTrigger id="filtro-estado" aria-label="Filtrar por estado">
                  <SelectValue placeholder="Todos" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todos</SelectItem>
                  <SelectItem value="DRAFT">Borrador</SelectItem>
                  <SelectItem value="PUBLISHED">Publicada</SelectItem>
                  <SelectItem value="ARCHIVED">Archivada</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex gap-2">
              <Button type="submit">Filtrar</Button>
              <Button asChild variant="ghost">
                <Link href="/admin/calculadoras">Limpiar</Link>
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {result.rows.length === 0 ? (
        <EmptyState
          title="No hay calculadoras con estos filtros"
          description={
            filters.search || filters.status || filters.categoryId
              ? "Prueba a limpiar los filtros o crea una calculadora nueva."
              : "El catálogo está vacío. Crea la primera calculadora o ejecuta el seed del proyecto."
          }
          icon={Calculator}
          action={
            canCreate ? (
              <Button asChild>
                <Link href="/admin/calculadoras/nueva">Nueva calculadora</Link>
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Card>
          <CardContent className="pt-6">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">Calculadora</TableHead>
                  <TableHead scope="col">Categoría</TableHead>
                  <TableHead scope="col">Estado</TableHead>
                  <TableHead scope="col" className="text-right">
                    Orden
                  </TableHead>
                  <TableHead scope="col" className="text-right">
                    Versiones
                  </TableHead>
                  <TableHead scope="col">Actualizada</TableHead>
                  <TableHead scope="col" className="text-right">
                    Acciones
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {result.rows.map((row) => {
                  const status = calculatorStatusLabel(row.status);
                  return (
                    <TableRow key={row.id}>
                      <TableCell>
                        <div className="grid gap-0.5">
                          <span className="font-medium text-foreground">{row.name}</span>
                          <span className="font-mono text-caption text-muted-foreground">
                            {row.slug}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>{row.category.name}</TableCell>
                      <TableCell>
                        <div className="flex flex-wrap items-center gap-1">
                          <StatusBadge label={status.label} tone={status.tone} />
                          {row.featured ? <Badge variant="info">Destacada</Badge> : null}
                        </div>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{row.order}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {row.versionCount}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-small text-muted-foreground">
                        {formatInstant(row.updatedAt)}
                      </TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-1">
                          {row.status === "PUBLISHED" ? (
                            <Button asChild variant="ghost" size="sm">
                              <a
                                href={`/calculadoras/${row.category.slug}/${row.slug}`}
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                Ver
                              </a>
                            </Button>
                          ) : null}
                          {canUpdate ? (
                            <Button asChild variant="outline" size="sm">
                              <Link href={`/admin/calculadoras/${row.id}`}>Editar</Link>
                            </Button>
                          ) : null}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>

            <PaginationBar
              basePath="/admin/calculadoras"
              page={result.page}
              pageSize={result.pageSize}
              total={result.total}
              filters={{
                q: filters.search || undefined,
                categoria: filters.categoryId || undefined,
                estado: filters.status || undefined,
              }}
            />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
