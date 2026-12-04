import type { Metadata } from "next";
import Link from "next/link";
import { FolderTree, Plus } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import { listAdminCategories } from "@/features/admin/categories/queries";
import { categoryKindLabels } from "@/features/admin/categories/schemas";
import { requireAdminPermission } from "@/features/admin/lib/guard";
import { formatInstant } from "@/lib/format";

export const metadata: Metadata = {
  title: "Categorías",
};

export default async function AdminCategoriesPage() {
  await requireAdminPermission("category.manage");
  const categories = await listAdminCategories();

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Categorías"
        eyebrow="Catálogo"
        description="Agrupaciones del catálogo de calculadoras y del blog. El orden define cómo aparecen en la navegación pública."
        actions={
          <Button asChild>
            <Link href="/admin/categorias/nueva">
              <Plus aria-hidden="true" className="size-4" />
              Nueva categoría
            </Link>
          </Button>
        }
      />

      {categories.length === 0 ? (
        <EmptyState
          title="Aún no hay categorías"
          description="Crea la primera categoría para poder publicar calculadoras o artículos."
          icon={FolderTree}
          action={
            <Button asChild>
              <Link href="/admin/categorias/nueva">Nueva categoría</Link>
            </Button>
          }
        />
      ) : (
        <Card>
          <CardContent className="pt-6">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">Categoría</TableHead>
                  <TableHead scope="col">Tipo</TableHead>
                  <TableHead scope="col">Estado</TableHead>
                  <TableHead scope="col" className="text-right">
                    Orden
                  </TableHead>
                  <TableHead scope="col" className="text-right">
                    Calculadoras
                  </TableHead>
                  <TableHead scope="col" className="text-right">
                    Artículos
                  </TableHead>
                  <TableHead scope="col">Actualizada</TableHead>
                  <TableHead scope="col" className="text-right">
                    Acciones
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {categories.map((category) => (
                  <TableRow key={category.id}>
                    <TableCell>
                      <div className="grid gap-0.5">
                        <span className="font-medium">{category.name}</span>
                        <span className="font-mono text-caption text-muted-foreground">
                          {category.slug}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>
                      {categoryKindLabels[category.kind as "CALCULATOR" | "BLOG"] ??
                        category.kind}
                    </TableCell>
                    <TableCell>
                      <Badge variant={category.isActive ? "success" : "secondary"}>
                        {category.isActive ? "Activa" : "Inactiva"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{category.order}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {category.calculators}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {category.articles}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-small text-muted-foreground">
                      {formatInstant(category.updatedAt)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button asChild variant="outline" size="sm">
                        <Link href={`/admin/categorias/${category.id}`}>Editar</Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
