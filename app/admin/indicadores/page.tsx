import type { Metadata } from "next";
import Link from "next/link";
import { ChartColumn } from "lucide-react";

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
import { formatNumber2 } from "@/lib/format";
import { listAdminIndicators } from "@/features/admin/indicators/queries";
import { requireAdminPermission, userCan } from "@/features/admin/lib/guard";

export const metadata: Metadata = {
  title: "Indicadores económicos",
};

export default async function AdminIndicatorsPage() {
  const user = await requireAdminPermission("param.view");
  const indicators = await listAdminIndicators();
  const canManage = userCan(user, "indicator.manage");

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Indicadores económicos"
        eyebrow="Catálogo"
        description={
          <>
            TRM, inflación y UVT con su fuente oficial. Las definiciones se
            siembran con el proyecto; los valores se registran solo cuando se
            corroboran. {canManage ? "" : "Tu rol puede consultar, pero no registrar valores."}
          </>
        }
      />

      {indicators.length === 0 ? (
        <EmptyState
          title="No hay indicadores definidos"
          description="Las definiciones se crean en el seed del proyecto. Mientras no existan, el sitio no muestra indicadores."
          icon={ChartColumn}
        />
      ) : (
        <Card>
          <CardContent className="pt-6">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">Indicador</TableHead>
                  <TableHead scope="col">Unidad</TableHead>
                  <TableHead scope="col">Último valor</TableHead>
                  <TableHead scope="col">Período</TableHead>
                  <TableHead scope="col">Fuente</TableHead>
                  <TableHead scope="col">Valores</TableHead>
                  <TableHead scope="col" className="text-right">
                    Acciones
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {indicators.map((indicator) => (
                  <TableRow key={indicator.id}>
                    <TableCell>
                      <div className="grid gap-0.5">
                        <span className="font-medium">{indicator.name}</span>
                        <span className="font-mono text-caption text-muted-foreground">
                          {indicator.key}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="text-small">{indicator.unit}</TableCell>
                    <TableCell>
                      {indicator.latest ? (
                        <span className="font-medium">
                          {formatNumber2(indicator.latest.value)}
                        </span>
                      ) : (
                        <Badge variant="warning">Sin valores</Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-small">
                      {indicator.latest?.periodLabel ?? "—"}
                    </TableCell>
                    <TableCell className="max-w-56 truncate text-small">
                      {indicator.sourceName}
                    </TableCell>
                    <TableCell className="tabular-nums">{indicator.valueCount}</TableCell>
                    <TableCell className="text-right">
                      <Button asChild variant="outline" size="sm">
                        <Link href={`/admin/indicadores/${indicator.key}`}>
                          {canManage ? "Registrar" : "Historial"}
                        </Link>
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
