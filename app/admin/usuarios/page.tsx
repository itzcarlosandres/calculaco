import type { Metadata } from "next";
import Link from "next/link";
import { Plus, Users } from "lucide-react";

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
import { roleLabel, userStatusLabel } from "@/features/admin/format";
import { requireAdminPermission } from "@/features/admin/lib/guard";
import { parseFilterParam, parsePageParam } from "@/features/admin/lib/validation";
import { listAdminUsers } from "@/features/admin/users/queries";
import { formatInstant } from "@/lib/format";

export const metadata: Metadata = {
  title: "Usuarios",
};

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function AdminUsersPage({ searchParams }: PageProps) {
  await requireAdminPermission("user.view");
  const params = await searchParams;

  const statusFilter = parseFilterParam(params.estado, 20);
  const filters = {
    search: parseFilterParam(params.q, 120),
    status: statusFilter === "todos" ? "" : statusFilter,
    page: parsePageParam(params.page),
  };

  const result = await listAdminUsers(filters);

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Usuarios"
        eyebrow="Sistema"
        description="Cuentas con acceso al panel. Los permisos efectivos son la unión de los roles asignados."
        actions={
          <Button asChild>
            <Link href="/admin/usuarios/nuevo">
              <Plus aria-hidden="true" className="size-4" />
              Nuevo usuario
            </Link>
          </Button>
        }
      />

      <Card>
        <CardContent className="pt-6">
          <form
            action="/admin/usuarios"
            method="get"
            className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 lg:items-end"
          >
            <div className="grid gap-2">
              <Label htmlFor="filtro-q">Buscar</Label>
              <Input
                id="filtro-q"
                name="q"
                type="search"
                defaultValue={filters.search}
                placeholder="Nombre o correo"
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="filtro-estado">Estado</Label>
              <Select name="estado" defaultValue={filters.status || "todos"}>
                <SelectTrigger id="filtro-estado" aria-label="Filtrar por estado">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todos</SelectItem>
                  <SelectItem value="ACTIVE">Activos</SelectItem>
                  <SelectItem value="SUSPENDED">Suspendidos</SelectItem>
                  <SelectItem value="INVITED">Invitados</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex gap-2">
              <Button type="submit">Filtrar</Button>
              <Button asChild variant="ghost">
                <Link href="/admin/usuarios">Limpiar</Link>
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {result.rows.length === 0 ? (
        <EmptyState
          title="No hay usuarios con estos filtros"
          description="Crea una cuenta nueva o ajusta la búsqueda."
          icon={Users}
          action={
            <Button asChild>
              <Link href="/admin/usuarios/nuevo">Nuevo usuario</Link>
            </Button>
          }
        />
      ) : (
        <Card>
          <CardContent className="pt-6">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">Usuario</TableHead>
                  <TableHead scope="col">Roles</TableHead>
                  <TableHead scope="col">Estado</TableHead>
                  <TableHead scope="col">2FA</TableHead>
                  <TableHead scope="col">Último acceso</TableHead>
                  <TableHead scope="col" className="text-right">
                    Acciones
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {result.rows.map((user) => {
                  const status = userStatusLabel(user.status);
                  return (
                    <TableRow key={user.id}>
                      <TableCell>
                        <div className="grid gap-0.5">
                          <span className="font-medium">{user.name}</span>
                          <span className="text-caption text-muted-foreground">
                            {user.email}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          {user.roles.length > 0 ? (
                            user.roles.map((role) => (
                              <Badge key={role} variant="secondary">
                                {roleLabel(role)}
                              </Badge>
                            ))
                          ) : (
                            <span className="text-caption text-muted-foreground">
                              Sin rol
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <StatusBadge label={status.label} tone={status.tone} />
                      </TableCell>
                      <TableCell>
                        <Badge variant={user.twoFactorEnabled ? "success" : "outline"}>
                          {user.twoFactorEnabled ? "Activo" : "Inactivo"}
                        </Badge>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-small text-muted-foreground">
                        {user.lastLoginAt ? formatInstant(user.lastLoginAt) : "Nunca"}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button asChild variant="outline" size="sm">
                          <Link href={`/admin/usuarios/${user.id}`}>Gestionar</Link>
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>

            <PaginationBar
              basePath="/admin/usuarios"
              page={result.page}
              pageSize={result.pageSize}
              total={result.total}
              filters={{
                q: filters.search || undefined,
                estado: filters.status || undefined,
              }}
            />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
