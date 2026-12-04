import type { Metadata } from "next";
import Link from "next/link";
import { ListChecks } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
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
import { aiJobStatusLabel, formatUsd } from "@/features/admin/format";
import { requireAdminPermission, userCan } from "@/features/admin/lib/guard";
import { formatDateTime } from "@/features/ai/format";
import { JobActions } from "@/features/ai/components/job-actions";
import { QueueAutoRefresh } from "@/features/ai/components/queue-auto-refresh";
import { getAiQueuePageData } from "@/features/ai/queries";
import { aiJobKindLabel } from "@/lib/ai/prompts";

export const metadata: Metadata = {
  title: "Cola de generación",
};

const FILTERS = [
  { key: null, label: "Todos" },
  { key: "QUEUED", label: "En cola" },
  { key: "RUNNING", label: "En ejecución" },
  { key: "COMPLETED", label: "Completados" },
  { key: "FAILED", label: "Fallidos" },
  { key: "CANCELLED", label: "Cancelados" },
] as const;

function filterCount(
  key: string | null,
  summary: {
    queued: number;
    running: number;
    completed: number;
    failed: number;
    cancelled: number;
    total: number;
  },
): number {
  switch (key) {
    case "QUEUED":
      return summary.queued;
    case "RUNNING":
      return summary.running;
    case "COMPLETED":
      return summary.completed;
    case "FAILED":
      return summary.failed;
    case "CANCELLED":
      return summary.cancelled;
    default:
      return summary.total;
  }
}

function filterHref(key: string | null): string {
  return key ? `/admin/ia/cola?estado=${key}` : "/admin/ia/cola";
}

export default async function AiQueuePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireAdminPermission("ai.view");
  const canManage = userCan(user, "ai.job.manage");
  const params = await searchParams;
  const rawStatus = typeof params.estado === "string" ? params.estado : null;
  const rawPage = typeof params.page === "string" ? Number(params.page) : 1;
  const page = Number.isFinite(rawPage) ? rawPage : 1;

  const data = await getAiQueuePageData({ status: rawStatus, page });
  const activeStatus = data.status;

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Cola de generación"
        eyebrow="IA"
        description={
          <>
            Trabajos persistentes en <code>AIJob</code>. El worker los reclama
            con bloqueo atómico, aplica backoff en los reintentos y respeta el
            presupuesto. La cancelación descarta el resultado antes de guardarlo.
          </>
        }
        actions={
          canManage ? null : (
            <Badge variant="outline">Solo lectura (ai.job.manage)</Badge>
          )
        }
      />

      <QueueAutoRefresh />

      <nav aria-label="Filtrar la cola por estado">
        <ul className="flex flex-wrap gap-2">
          {FILTERS.map((filter) => {
            const isActive =
              filter.key === null
                ? activeStatus === null
                : activeStatus === filter.key;
            return (
              <li key={filter.key ?? "todos"}>
                <Link
                  href={filterHref(filter.key)}
                  aria-current={isActive ? "page" : undefined}
                  className={
                    isActive
                      ? "inline-flex h-11 items-center gap-2 rounded-md bg-primary px-3 text-small font-medium text-primary-foreground"
                      : "inline-flex h-11 items-center gap-2 rounded-md border border-border bg-card px-3 text-small font-medium text-foreground hover:bg-muted"
                  }
                >
                  {filter.label}
                  <Badge variant={isActive ? "secondary" : "outline"}>
                    {filterCount(filter.key, data.summary)}
                  </Badge>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {data.summary.running > 0 && !canManage ? (
        <Alert variant="info">
          <AlertTitle>Trabajos en ejecución</AlertTitle>
          <AlertDescription>
            Hay {data.summary.running} trabajo(s) ejecutándose. Necesitas{" "}
            <code>ai.job.manage</code> para cancelarlos o reintentarlos.
          </AlertDescription>
        </Alert>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-h4">
            <ListChecks aria-hidden="true" className="size-4" />
            Trabajos
          </CardTitle>
          <CardDescription>
            {data.total === 0
              ? "No hay trabajos con este filtro."
              : `${data.total} trabajo(s) registrados. Los más recientes primero.`}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          {data.jobs.length === 0 ? (
            <EmptyState
              title="Sin trabajos en la cola"
              description="Encola una generación desde el AI Studio o la generación masiva. Cuando el worker esté activo y el proveedor configurado, aparecerán aquí con su progreso real."
              icon={ListChecks}
            />
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead scope="col">Tipo / tema</TableHead>
                    <TableHead scope="col">Estado</TableHead>
                    <TableHead scope="col">Progreso</TableHead>
                    <TableHead scope="col">Intentos</TableHead>
                    <TableHead scope="col">Costo</TableHead>
                    <TableHead scope="col">Creación</TableHead>
                    <TableHead scope="col">Error</TableHead>
                    <TableHead scope="col" className="text-right">
                      Acciones
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.jobs.map((job) => {
                    const status = aiJobStatusLabel(job.status);
                    const cost =
                      job.costUsd === null ? null : Number(job.costUsd.toString());
                    return (
                      <TableRow key={job.id}>
                        <TableCell className="max-w-64">
                          <p className="font-medium">
                            {aiJobKindLabel(job.kind)}
                          </p>
                          <p
                            className="truncate text-caption text-muted-foreground"
                            title={job.topic ?? undefined}
                          >
                            {job.topic ?? "Sin tema"}
                          </p>
                          {job.prompt ? (
                            <p className="text-caption text-muted-foreground">
                              Plantilla: {job.prompt.name}
                            </p>
                          ) : null}
                        </TableCell>
                        <TableCell>
                          <StatusBadge label={status.label} tone={status.tone} />
                        </TableCell>
                        <TableCell>
                          <div className="flex min-w-24 flex-col gap-1">
                            <Progress
                              value={job.progress}
                              aria-label={`Progreso ${job.progress}%`}
                            />
                            <span className="text-caption tabular-nums text-muted-foreground">
                              {job.progress}%
                            </span>
                          </div>
                        </TableCell>
                        <TableCell className="whitespace-nowrap tabular-nums">
                          {job.attempts} / {job.maxAttempts}
                        </TableCell>
                        <TableCell className="whitespace-nowrap tabular-nums">
                          {cost === null ? "—" : formatUsd(cost, 4)}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          {formatDateTime(job.createdAt.toISOString())}
                        </TableCell>
                        <TableCell className="max-w-56">
                          {job.errorMessage ? (
                            <span
                              className="line-clamp-2 text-caption text-destructive"
                              title={job.errorMessage}
                            >
                              {job.errorMessage}
                            </span>
                          ) : (
                            <span className="text-caption text-muted-foreground">
                              —
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          {canManage ? (
                            <div className="flex justify-end">
                              <JobActions jobId={job.id} status={job.status} />
                            </div>
                          ) : (
                            <span className="text-caption text-muted-foreground">
                              —
                            </span>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>

              <PaginationBar
                basePath="/admin/ia/cola"
                page={data.page}
                pageSize={data.pageSize}
                total={data.total}
                filters={activeStatus ? { estado: activeStatus } : {}}
              />
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
