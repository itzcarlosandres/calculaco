import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { AdminPageHeader } from "@/features/admin/components/page-header";
import { CalculatorForm } from "@/features/admin/calculators/components/calculator-form";
import {
  getAdminCalculator,
  listCalculatorCategoryOptions,
  listEngineOptions,
  listRelatedCalculatorOptions,
} from "@/features/admin/calculators/queries";
import { type CalculatorFormValues } from "@/features/admin/calculators/schemas";
import { requireAdminPermission, userCan } from "@/features/admin/lib/guard";
import { getUserNameMap } from "@/features/admin/lib/user-names";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatInstant } from "@/lib/format";

export const metadata: Metadata = {
  title: "Editar calculadora",
};

type PageProps = {
  params: Promise<{ id: string }>;
};

export default async function EditCalculatorPage({ params }: PageProps) {
  const user = await requireAdminPermission("calculator.update");
  const { id } = await params;

  const [calculator, categories, engines, related] = await Promise.all([
    getAdminCalculator(id),
    listCalculatorCategoryOptions(),
    Promise.resolve(listEngineOptions()),
    listRelatedCalculatorOptions(id),
  ]);

  if (!calculator) notFound();

  const authorNames = await getUserNameMap(
    calculator.versions.map((version) => version.changedBy),
  );

  const defaultValues: CalculatorFormValues = {
    name: calculator.name,
    slug: calculator.slug,
    categoryId: calculator.categoryId,
    engineKey: calculator.engineKey,
    icon: calculator.icon,
    shortDescription: calculator.shortDescription,
    longDescription: calculator.longDescription ?? "",
    status: calculator.status as CalculatorFormValues["status"],
    featured: calculator.featured,
    order: String(calculator.order),
    seoTitle: calculator.seoTitle ?? "",
    seoDescription: calculator.seoDescription ?? "",
    contentHtml: calculator.contentHtml ?? "",
    relatedIds: calculator.relatedIds,
    adExcluded: calculator.adExcluded,
    changeNote: "",
  };

  const canPublish = userCan(user, "calculator.publish");
  const canArchive = userCan(user, "calculator.delete");
  const publicUrl =
    calculator.status === "PUBLISHED"
      ? `/calculadoras/${calculator.category.slug}/${calculator.slug}`
      : null;

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title={`Editar: ${calculator.name}`}
        eyebrow="Catálogo"
        description={
          <>
            Slug <code>{calculator.slug}</code> · última edición{" "}
            {formatInstant(calculator.updatedAt)}. Cada guardado crea una nueva
            versión y un registro de auditoría.
          </>
        }
        actions={
          calculator.status === "PUBLISHED" ? (
            <Button asChild variant="outline">
              <a
                href={`/calculadoras/${calculator.category.slug}/${calculator.slug}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                Ver pública
              </a>
            </Button>
          ) : (
            <Badge variant="outline">Sin vista pública (no publicada)</Badge>
          )
        }
      />

      <CalculatorForm
        mode="edit"
        calculatorId={calculator.id}
        categories={categories}
        engines={engines}
        related={related}
        defaultValues={defaultValues}
        canPublish={canPublish}
        canArchive={canArchive}
        publicUrl={publicUrl}
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-h4">Historial de versiones</CardTitle>
          <CardDescription>
            Últimas 10 versiones guardadas desde el panel o el seed. El contenido
            completo de cada versión queda en <code>CalculatorVersion</code>.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {calculator.versions.length === 0 ? (
            <p className="text-small text-muted-foreground">
              Esta calculadora aún no tiene versiones registradas.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">Versión</TableHead>
                  <TableHead scope="col">Nota</TableHead>
                  <TableHead scope="col">Autor</TableHead>
                  <TableHead scope="col">Fecha</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {calculator.versions.map((version) => (
                  <TableRow key={version.id}>
                    <TableCell>
                      <Badge variant="outline">v{version.version}</Badge>
                    </TableCell>
                    <TableCell>{version.changeNote ?? "—"}</TableCell>
                    <TableCell>
                      {version.changedBy
                        ? (authorNames.get(version.changedBy) ?? "Usuario del panel")
                        : "Sistema"}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {formatInstant(version.createdAt)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
