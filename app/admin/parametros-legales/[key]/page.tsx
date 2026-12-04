import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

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
import { AdminPageHeader } from "@/features/admin/components/page-header";
import { StatusBadge } from "@/features/admin/components/status-badge";
import {
  formatParameterValue,
  legalParameterStatusLabel,
} from "@/features/admin/format";
import { NewLegalParameterVersionForm } from "@/features/admin/legal-parameters/components/new-version-form";
import { getAdminLegalParameter } from "@/features/admin/legal-parameters/queries";
import { paramUnitLabels } from "@/features/admin/legal-parameters/schemas";
import { requireAdminPermission, userCan } from "@/features/admin/lib/guard";
import { formatInstant } from "@/lib/format";

export const metadata: Metadata = {
  title: "Historial de parámetro legal",
};

type PageProps = {
  params: Promise<{ key: string }>;
};

export default async function LegalParameterDetailPage({ params }: PageProps) {
  const user = await requireAdminPermission("param.view");
  const { key } = await params;
  const parameter = await getAdminLegalParameter(key);
  if (!parameter) notFound();

  const canManage = userCan(user, "param.manage");
  const current = parameter.current;
  const currentStatus = legalParameterStatusLabel(current?.status);

  const currentSummary = current
    ? `${formatParameterValue(current.value, parameter.unit, current.textValue)} · ${
        currentStatus.label
      } · vigente desde ${current.validFrom}${
        current.validTo ? ` hasta ${current.validTo}` : " sin fecha de fin"
      }${current.sourceName ? ` · Fuente: ${current.sourceName}` : ""}`
    : null;

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title={parameter.label}
        eyebrow="Parámetros legales"
        description={
          <>
            Clave <code>{parameter.key}</code> · categoría {parameter.category} ·
            unidad {paramUnitLabels[parameter.unit] ?? parameter.unit}.
            {parameter.description ? ` ${parameter.description}` : ""}
          </>
        }
        actions={
          <Button asChild variant="outline">
            <Link href="/admin/parametros-legales">Volver al listado</Link>
          </Button>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-h4">Versión vigente hoy</CardTitle>
          <CardDescription>
            Calculada con la fecha civil de Colombia (America/Bogota). Si no hay
            versión vigente, las calculadoras que dependen de este parámetro se
            bloquean.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {current ? (
            <dl className="grid gap-3 sm:grid-cols-2">
              <div>
                <dt className="text-caption text-muted-foreground uppercase">Valor</dt>
                <dd className="text-h4 font-semibold">
                  {formatParameterValue(current.value, parameter.unit, current.textValue)}
                </dd>
              </div>
              <div>
                <dt className="text-caption text-muted-foreground uppercase">Estado</dt>
                <dd>
                  <StatusBadge label={currentStatus.label} tone={currentStatus.tone} />
                </dd>
              </div>
              <div>
                <dt className="text-caption text-muted-foreground uppercase">Vigencia</dt>
                <dd className="text-small">
                  {current.validFrom} → {current.validTo ?? "sin fin"}
                </dd>
              </div>
              <div>
                <dt className="text-caption text-muted-foreground uppercase">Fuente</dt>
                <dd className="text-small">
                  {current.sourceUrl ? (
                    <a
                      href={current.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="link"
                    >
                      {current.sourceName ?? current.sourceUrl}
                    </a>
                  ) : (
                    (current.sourceName ?? "Sin fuente registrada")
                  )}
                  {current.normativeRef ? (
                    <span className="block text-muted-foreground">
                      {current.normativeRef}
                    </span>
                  ) : null}
                </dd>
              </div>
              <div>
                <dt className="text-caption text-muted-foreground uppercase">
                  Verificación
                </dt>
                <dd className="text-small">
                  {current.verifiedAt
                    ? `Verificado el ${current.verifiedAt}`
                    : "Sin fecha de verificación"}
                </dd>
              </div>
              {current.changeNote ? (
                <div className="sm:col-span-2">
                  <dt className="text-caption text-muted-foreground uppercase">Nota</dt>
                  <dd className="text-small">{current.changeNote}</dd>
                </div>
              ) : null}
            </dl>
          ) : (
            <p className="text-small text-muted-foreground">
              No hay ninguna versión vigente para la fecha de hoy. Registra una
              versión con su fuente oficial.
            </p>
          )}
        </CardContent>
      </Card>

      {canManage ? (
        <NewLegalParameterVersionForm
          parameterKey={parameter.key}
          parameterLabel={parameter.label}
          unit={parameter.unit}
          currentSummary={currentSummary}
        />
      ) : (
        <p className="text-small text-muted-foreground">
          Tu rol no tiene permiso para registrar versiones de parámetros legales.
        </p>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-h4">Historial de versiones</CardTitle>
          <CardDescription>
            Todas las versiones registradas, de la más reciente a la más antigua.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {parameter.versions.length === 0 ? (
            <p className="text-small text-muted-foreground">
              Este parámetro no tiene versiones registradas.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">Vigencia</TableHead>
                  <TableHead scope="col">Valor</TableHead>
                  <TableHead scope="col">Estado</TableHead>
                  <TableHead scope="col">Fuente</TableHead>
                  <TableHead scope="col">Verificado</TableHead>
                  <TableHead scope="col">Registrada</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {parameter.versions.map((version) => {
                  const status = legalParameterStatusLabel(version.status);
                  return (
                    <TableRow key={version.id}>
                      <TableCell className="whitespace-nowrap text-small">
                        {version.validFrom} → {version.validTo ?? "sin fin"}
                      </TableCell>
                      <TableCell className="font-medium">
                        {formatParameterValue(version.value, parameter.unit, version.textValue)}
                      </TableCell>
                      <TableCell>
                        <StatusBadge label={status.label} tone={status.tone} />
                      </TableCell>
                      <TableCell className="max-w-56 truncate text-small">
                        {version.sourceName ?? "—"}
                        {version.sourceUrl ? (
                          <a
                            href={version.sourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="link ml-1"
                          >
                            URL
                          </a>
                        ) : null}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-small">
                        {version.verifiedAt ?? "—"}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-small text-muted-foreground">
                        {formatInstant(version.createdAt)}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {current ? (
        <p className="text-caption text-muted-foreground">
          <Badge variant="outline">Nota</Badge> El valor se compara por fecha civil;
          las calculadoras usan el snapshot de parámetros vigente a la fecha de
          cálculo, nunca un valor «actual» implícito.
        </p>
      ) : null}
    </div>
  );
}
