import type { Metadata } from "next";
import { Fragment } from "react";
import Link from "next/link";
import { ClipboardList } from "lucide-react";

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
import { StatusBadge } from "@/features/admin/components/status-badge";
import {
  formatParameterValue,
  legalParameterStatusLabel,
} from "@/features/admin/format";
import {
  listAdminLegalParameters,
  type AdminLegalParameter,
} from "@/features/admin/legal-parameters/queries";
import { paramUnitLabels } from "@/features/admin/legal-parameters/schemas";
import { requireAdminPermission, userCan } from "@/features/admin/lib/guard";

export const metadata: Metadata = {
  title: "Parámetros legales",
};

/** Agrupa por categoría conservando el orden del repositorio. */
function groupByCategory(
  parameters: AdminLegalParameter[],
): Array<[string, AdminLegalParameter[]]> {
  const groups = new Map<string, AdminLegalParameter[]>();
  for (const parameter of parameters) {
    const group = groups.get(parameter.category) ?? [];
    group.push(parameter);
    groups.set(parameter.category, group);
  }
  return [...groups.entries()];
}

export default async function AdminLegalParametersPage() {
  const user = await requireAdminPermission("param.view");
  const parameters = await listAdminLegalParameters();
  const canManage = userCan(user, "param.manage");

  const pending = parameters.filter(
    (parameter) => !parameter.current || parameter.current.status !== "VERIFIED",
  ).length;

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Parámetros legales"
        eyebrow="Catálogo"
        description={
          <>
            Valores oficiales que usan los motores de cálculo, agrupados por
            categoría. {parameters.length} parámetros definidos; {pending} sin
            versión verificada vigente hoy.
            {canManage
              ? " Al guardar una versión nueva, la vigencia anterior se cierra automáticamente."
              : " Tu rol puede consultar, pero no modificar parámetros."}
          </>
        }
      />

      {parameters.length === 0 ? (
        <EmptyState
          title="No hay parámetros legales definidos"
          description="Ejecuta el seed del proyecto o crea las definiciones en la base de datos. Las calculadoras dependientes se bloquean mientras falten parámetros."
          icon={ClipboardList}
        />
      ) : (
        <Card>
          <CardContent className="pt-6">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">Parámetro</TableHead>
                  <TableHead scope="col">Unidad</TableHead>
                  <TableHead scope="col">Valor vigente</TableHead>
                  <TableHead scope="col">Estado</TableHead>
                  <TableHead scope="col">Vigencia actual</TableHead>
                  <TableHead scope="col" className="text-right">
                    Acciones
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {groupByCategory(parameters).map(([category, group]) => (
                  <Fragment key={category}>
                    <TableRow>
                      <TableCell colSpan={6} className="bg-muted/60">
                        <span className="text-caption font-semibold tracking-wide text-muted-foreground uppercase">
                          {category}
                        </span>
                      </TableCell>
                    </TableRow>
                    {group.map((parameter) => {
                      const current = parameter.current;
                      const status = legalParameterStatusLabel(current?.status);
                      return (
                        <TableRow key={parameter.key}>
                          <TableCell>
                            <div className="grid gap-0.5">
                              <span className="font-medium">{parameter.label}</span>
                              <span className="font-mono text-caption text-muted-foreground">
                                {parameter.key}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell className="text-small">
                            {paramUnitLabels[parameter.unit] ?? parameter.unit}
                          </TableCell>
                          <TableCell className="font-medium">
                            {formatParameterValue(
                              current?.value,
                              parameter.unit,
                              current?.textValue,
                            )}
                          </TableCell>
                          <TableCell>
                            {current ? (
                              <StatusBadge label={status.label} tone={status.tone} />
                            ) : (
                              <Badge variant="warning">Sin versión vigente</Badge>
                            )}
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-small">
                            {current
                              ? formatCivilRange(current.validFrom, current.validTo)
                              : "—"}
                          </TableCell>
                          <TableCell className="text-right">
                            <Button asChild variant="outline" size="sm">
                              <Link href={`/admin/parametros-legales/${parameter.key}`}>
                                Historial
                              </Link>
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </Fragment>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {!canManage ? (
        <p className="text-small text-muted-foreground">
          Para modificar parámetros necesitas el permiso «Modificar parámetros
          legales» (rol Administrador o Superadministrador).
        </p>
      ) : null}
    </div>
  );
}

/** Rango de vigencia legible con fechas civiles. */
function formatCivilRange(validFrom: string, validTo: string | null): string {
  const from = validFrom || "—";
  const to = validTo ?? "sin fin";
  return `${from} → ${to}`;
}
