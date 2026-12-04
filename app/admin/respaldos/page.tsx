import type { Metadata } from "next";
import { DatabaseBackup, RefreshCw } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { AsyncActionButton } from "@/features/admin/components/async-action-button";
import { AdminPageHeader } from "@/features/admin/components/page-header";
import { EmptyState } from "@/features/admin/components/empty-state";
import { PaginationBar } from "@/features/admin/components/pagination-bar";
import { StatusBadge } from "@/features/admin/components/status-badge";
import { createBackupAction } from "@/features/admin/backups/actions";
import { listAdminBackups } from "@/features/admin/backups/queries";
import { backupScriptExists } from "@/features/admin/backups/runtime";
import { backupStatusLabel, formatBytes } from "@/features/admin/format";
import { requireAdminPermission, userCan } from "@/features/admin/lib/guard";
import { parsePageParam } from "@/features/admin/lib/validation";
import { formatInstant, formatNumber } from "@/lib/format";

export const metadata: Metadata = {
  title: "Respaldos",
};

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function AdminBackupsPage({ searchParams }: PageProps) {
  const user = await requireAdminPermission("backup.view");
  const params = await searchParams;
  const page = parsePageParam(params.page);

  const [result, scriptAvailable] = await Promise.all([
    listAdminBackups(page),
    Promise.resolve(backupScriptExists()),
  ]);

  const canRun = userCan(user, "backup.run");

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Respaldos"
        eyebrow="Sistema"
        description={
          <>
            Registros reales de <code>BackupRecord</code>: pg_dump en formato
            personalizado + gzip, con tamaño y checksum SHA-256. La política de
            retención, el comando y la restauración están documentados en{" "}
            <code>docs/BACKUPS.md</code>. Cada solicitud desde el panel queda en
            auditoría.
          </>
        }
        actions={
          canRun ? (
            <AsyncActionButton
              action={createBackupAction}
              label="Crear respaldo"
              pendingLabel="Iniciando…"
              variant="default"
              successMessage="Respaldo iniciado."
              disabled={!scriptAvailable}
              disabledReason={
                scriptAvailable
                  ? undefined
                  : "El script scripts/backup.ts no existe en esta instalación; consulta docs/BACKUPS.md."
              }
            />
          ) : null
        }
      />

      {!scriptAvailable ? (
        <Alert variant="warning">
          <AlertTitle>El script de respaldo no está desplegado</AlertTitle>
          <AlertDescription>
            El botón «Crear respaldo» está deshabilitado porque no se encontró{" "}
            <code>scripts/backup.ts</code> en el directorio de la aplicación. En
            producción debe desplegarse el script y tener <code>pg_dump</code>{" "}
            disponible en el PATH. Los registros existentes se pueden consultar
            igualmente.
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="gap-1 py-5">
          <CardHeader className="px-5">
            <CardDescription>Total de respaldos</CardDescription>
            <CardTitle className="text-h2 tabular-nums">
              {formatNumber(result.total)}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card className="gap-1 py-5">
          <CardHeader className="px-5">
            <CardDescription>Completados</CardDescription>
            <CardTitle className="text-h2 tabular-nums">
              {formatNumber(result.completed)}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card className="gap-1 py-5">
          <CardHeader className="px-5">
            <CardDescription>Fallidos</CardDescription>
            <CardTitle className="text-h2 tabular-nums">
              {formatNumber(result.failed)}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card className="gap-1 py-5">
          <CardHeader className="px-5">
            <CardDescription>Último completado</CardDescription>
            <CardTitle className="text-h4 font-semibold">
              {result.lastCompleted?.finishedAt
                ? formatInstant(result.lastCompleted.finishedAt)
                : "Sin respaldos"}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      {result.rows.length === 0 ? (
        <EmptyState
          title="Todavía no hay respaldos registrados"
          description={
            scriptAvailable
              ? "Usa «Crear respaldo» para ejecutar el script. El registro aparecerá aquí cuando el proceso termine o falle."
              : "No hay respaldos en esta instalación y el script no está desplegado. Revisa docs/BACKUPS.md."
          }
          icon={DatabaseBackup}
        />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-h4">
              <RefreshCw aria-hidden="true" className="size-4" />
              Historial
            </CardTitle>
            <CardDescription>
              Los respaldos en estado RUNNING se actualizan cuando el script
              termina. Si un proceso se interrumpe, el registro queda en RUNNING y
              hay que revisarlo manualmente.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">Archivo</TableHead>
                  <TableHead scope="col">Tipo</TableHead>
                  <TableHead scope="col">Estado</TableHead>
                  <TableHead scope="col" className="text-right">
                    Tamaño
                  </TableHead>
                  <TableHead scope="col">Checksum SHA-256</TableHead>
                  <TableHead scope="col">Inicio</TableHead>
                  <TableHead scope="col">Fin</TableHead>
                  <TableHead scope="col">Notas</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {result.rows.map((backup) => {
                  const status = backupStatusLabel(backup.status);
                  return (
                    <TableRow key={backup.id}>
                      <TableCell>
                        <div className="grid gap-0.5">
                          <span className="font-mono text-caption break-all">
                            {backup.filename}
                          </span>
                          <span className="text-caption text-muted-foreground">
                            {backup.createdByName ?? "Sistema"}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">{backup.kind}</Badge>
                      </TableCell>
                      <TableCell>
                        <StatusBadge label={status.label} tone={status.tone} />
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatBytes(backup.sizeBytes)}
                      </TableCell>
                      <TableCell>
                        {backup.checksum ? (
                          <code
                            className="block max-w-48 truncate text-caption"
                            title={backup.checksum}
                          >
                            {backup.checksum.slice(0, 16)}…
                          </code>
                        ) : (
                          <span className="text-caption text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-small">
                        {formatInstant(backup.startedAt)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-small">
                        {backup.finishedAt ? formatInstant(backup.finishedAt) : "—"}
                      </TableCell>
                      <TableCell className="max-w-64 truncate text-caption text-muted-foreground">
                        {backup.notes ?? "—"}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>

            <PaginationBar
              basePath="/admin/respaldos"
              page={result.page}
              pageSize={result.pageSize}
              total={result.total}
            />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
