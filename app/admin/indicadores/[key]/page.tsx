import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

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
import { AdminPageHeader } from "@/features/admin/components/page-header";
import { IndicatorValueForm } from "@/features/admin/indicators/components/indicator-value-form";
import { getAdminIndicator } from "@/features/admin/indicators/queries";
import { requireAdminPermission, userCan } from "@/features/admin/lib/guard";
import { formatInstant, formatNumber2 } from "@/lib/format";

export const metadata: Metadata = {
  title: "Indicador económico",
};

type PageProps = {
  params: Promise<{ key: string }>;
};

export default async function IndicatorDetailPage({ params }: PageProps) {
  const user = await requireAdminPermission("param.view");
  const { key } = await params;
  const indicator = await getAdminIndicator(key);
  if (!indicator) notFound();

  const canManage = userCan(user, "indicator.manage");

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title={indicator.name}
        eyebrow="Indicadores económicos"
        description={
          <>
            Clave <code>{indicator.key}</code> · unidad {indicator.unit} · fuente{" "}
            {indicator.sourceName}
            {indicator.sourceUrl ? (
              <>
                {" "}
                (
                <a
                  href={indicator.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="link"
                >
                  enlace oficial
                </a>
                )
              </>
            ) : null}
            .{indicator.description ? ` ${indicator.description}` : ""}
          </>
        }
        actions={
          <Button asChild variant="outline">
            <Link href="/admin/indicadores">Volver al listado</Link>
          </Button>
        }
      />

      {canManage ? (
        <IndicatorValueForm
          indicatorKey={indicator.key}
          indicatorName={indicator.name}
          unit={indicator.unit}
          sourceName={indicator.sourceName}
          sourceUrl={indicator.sourceUrl}
        />
      ) : (
        <p className="text-small text-muted-foreground">
          Tu rol no tiene permiso para registrar valores de indicadores.
        </p>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-h4">Historial de valores</CardTitle>
          <CardDescription>
            {indicator.valueCount} valor(es) registrados. Cada registro queda en la
            auditoría.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {indicator.values.length === 0 ? (
            <p className="text-small text-muted-foreground">
              Este indicador no tiene valores registrados todavía. El sitio público
              mostrará el estado «pendiente de actualización».
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">Fecha del dato</TableHead>
                  <TableHead scope="col">Valor</TableHead>
                  <TableHead scope="col">Período</TableHead>
                  <TableHead scope="col">Verificado</TableHead>
                  <TableHead scope="col">Registrado</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {indicator.values.map((value) => (
                  <TableRow key={value.id}>
                    <TableCell className="whitespace-nowrap">{value.validFrom}</TableCell>
                    <TableCell className="font-medium">
                      {formatNumber2(value.value)}
                    </TableCell>
                    <TableCell>{value.periodLabel}</TableCell>
                    <TableCell className="whitespace-nowrap text-small">
                      {value.verifiedAt ?? "—"}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-small text-muted-foreground">
                      {formatInstant(value.createdAt)}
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
