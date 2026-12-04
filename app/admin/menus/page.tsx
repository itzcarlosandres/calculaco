import type { Metadata } from "next";
import Link from "next/link";
import { ListTree } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { MenuForm } from "@/features/admin/menus/components/menu-form";
import { menuLocationLabel } from "@/features/admin/menus/lib/locations";
import { forbidden, requirePermission } from "@/lib/auth/session";
import { listMenus } from "@/services/menu";

/**
 * `/admin/menus` — menús de navegación del sitio.
 *
 * Cada menú se identifica por su clave y se asigna a una ubicación (encabezado,
 * pie, pie legal, móvil). Al guardar se invalida `/` porque header y footer
 * consumen estos menús.
 */

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Menús",
  description: "Navegación del encabezado y del pie del sitio.",
  robots: { index: false, follow: false },
};

export default async function AdminMenusPage() {
  const user = await requirePermission("menu.manage");
  if (!user) {
    await forbidden("menu.manage");
    return null;
  }

  const menus = await listMenus();

  return (
    <div className="grid gap-6">
      <AdminPageHeader
        eyebrow="Contenido"
        title="Menús"
        description="Define la navegación del sitio. Los ítems se ordenan y admiten un nivel de anidación."
      />

      {menus.length === 0 ? (
        <EmptyState
          icon={ListTree}
          title="Todavía no hay menús"
          description="Crea el primer menú para que el sitio tenga navegación configurable. Mientras tanto, el sitio usa la navegación base."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-soft">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Menú</TableHead>
                <TableHead>Ubicación</TableHead>
                <TableHead>Ítems</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead className="text-right">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {menus.map((menu) => (
                <TableRow key={menu.id}>
                  <TableCell>
                    <Link
                      href={`/admin/menus/${menu.id}`}
                      className="font-medium text-foreground underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {menu.name}
                    </Link>
                    <p className="text-caption text-muted-foreground">
                      key: {menu.key}
                    </p>
                  </TableCell>
                  <TableCell>
                    <Badge variant="secondary">{menuLocationLabel(menu.location)}</Badge>
                  </TableCell>
                  <TableCell className="text-small text-muted-foreground">
                    {menu.items.length}
                  </TableCell>
                  <TableCell>
                    {menu.isActive ? (
                      <Badge variant="success">Activo</Badge>
                    ) : (
                      <Badge variant="outline">Inactivo</Badge>
                    )}
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-end">
                      <Button size="sm" variant="outline" asChild>
                        <Link href={`/admin/menus/${menu.id}`}>Editar e ítems</Link>
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Crear menú</CardTitle>
        </CardHeader>
        <CardContent>
          <MenuForm
            mode="create"
            initialValues={{
              key: "",
              name: "",
              location: "HEADER",
              isActive: true,
            }}
          />
        </CardContent>
      </Card>
    </div>
  );
}
