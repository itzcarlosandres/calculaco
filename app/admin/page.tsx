import type { Metadata } from "next";
import Link from "next/link";
import {
  Activity,
  ChartColumn,
  CircleCheck,
  CircleAlert,
  Gauge,
  Search,
  Sparkles,
} from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
  aiJobStatusLabel,
  articleStatusLabel,
  formatUsd,
} from "@/features/admin/format";
import { getDashboardData } from "@/features/admin/dashboard/queries";
import { formatInstant, formatNumber } from "@/lib/format";
import { getPendingLegalParameters } from "@/services/legal-parameters.service";

export const metadata: Metadata = {
  title: "Dashboard",
};

/** Tarjeta de métrica: valor real de la base o guion si no hay datos. */
function MetricCard({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <Card className="gap-2 py-5">
      <CardHeader className="gap-1 px-5">
        <CardDescription>{label}</CardDescription>
        <CardTitle className="text-h2 font-semibold tabular-nums">{value}</CardTitle>
      </CardHeader>
      {hint ? (
        <CardContent className="px-5">
          <p className="text-caption text-muted-foreground">{hint}</p>
        </CardContent>
      ) : null}
    </Card>
  );
}

export default async function AdminDashboardPage() {
  const data = await getDashboardData();

  // Estado real de los parámetros obligatorios con el snapshot vigente.
  let pendingParameters: number | null = null;
  try {
    pendingParameters = (await getPendingLegalParameters()).length;
  } catch {
    pendingParameters = null;
  }

  const aiJobs = ["QUEUED", "RUNNING", "COMPLETED", "FAILED", "CANCELLED"].map(
    (status) => ({
      status,
      count: data.ai.jobsByStatus.find((row) => row.status === status)?.count ?? 0,
    }),
  );

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Dashboard"
        eyebrow="Panel administrativo"
        description={
          <>
            Estado real de CalculaCO según la base de datos. Datos de{" "}
            {formatInstant(data.generatedAt)} (America/Bogota). Las métricas sin
            actividad se muestran vacías: no se inventan cifras.
          </>
        }
        actions={
          <Button asChild variant="outline">
            <Link href="/admin/auditoria">Ver auditoría</Link>
          </Button>
        }
      />

      {!data.system.databaseOk ? (
        <Alert variant="destructive">
          <AlertTitle>La base de datos no responde</AlertTitle>
          <AlertDescription>
            Las métricas de esta página pueden estar incompletas. Revisa el
            servicio de PostgreSQL y el endpoint <code>/api/health</code>.
          </AlertDescription>
        </Alert>
      ) : null}

      <section aria-labelledby="metricas-catalogo" className="space-y-3">
        <h2 id="metricas-catalogo" className="text-h4 font-semibold text-foreground">
          Catálogo y contenido
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard
            label="Calculadoras (sin borrados)"
            value={formatNumber(data.calculators.total)}
            hint={`${formatNumber(data.calculators.published)} publicadas · ${formatNumber(
              data.calculators.draft,
            )} en borrador · ${formatNumber(data.calculators.archived)} archivadas`}
          />
          <MetricCard
            label="Categorías activas"
            value={formatNumber(data.categories.calculator + data.categories.blog)}
            hint={`${formatNumber(data.categories.calculator)} de calculadoras · ${formatNumber(
              data.categories.blog,
            )} del blog`}
          />
          <MetricCard
            label="Artículos"
            value={formatNumber(data.articles.total)}
            hint={
              data.articles.byStatus.length > 0
                ? data.articles.byStatus
                    .map(
                      (row) =>
                        `${articleStatusLabel(row.status).label}: ${formatNumber(row.count)}`,
                    )
                    .join(" · ")
                : "Sin artículos registrados todavía"
            }
          />
          <MetricCard
            label="Parámetros pendientes de verificación"
            value={pendingParameters === null ? "—" : formatNumber(pendingParameters)}
            hint={
              pendingParameters === null
                ? "No fue posible leer el snapshot de parámetros"
                : `${formatNumber(data.legalParameters.total)} definiciones · ${formatNumber(
                    data.legalParameters.pendingVersions,
                  )} versiones en revisión`
            }
          />
        </div>
      </section>

      <section aria-labelledby="metricas-actividad" className="space-y-3">
        <h2 id="metricas-actividad" className="text-h4 font-semibold text-foreground">
          Actividad (últimos 30 días)
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard
            label="Eventos de analítica"
            value={formatNumber(data.analytics.events)}
            hint="Registros de AnalyticsEvent; nunca incluyen datos financieros del usuario"
          />
          <MetricCard
            label="Búsquedas internas"
            value={formatNumber(data.searches.total)}
            hint="Consultas guardadas en SearchLog"
          />
          <MetricCard
            label="Trabajos de IA"
            value={formatNumber(data.ai.jobsLast30d)}
            hint={`Tokens: ${formatNumber(data.ai.tokensIn)} entrada / ${formatNumber(
              data.ai.tokensOut,
            )} salida`}
          />
          <MetricCard
            label="Costo de IA"
            value={formatUsd(data.ai.costUsd)}
            hint="Suma de AIUsage en dólares (no incluye presupuesto comprometido)"
          />
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-h4">
              <ChartColumn aria-hidden="true" className="size-4" />
              Calculadoras más usadas
            </CardTitle>
            <CardDescription>
              Eventos de analítica con calculadora asociada en los últimos 30
              días.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {data.analytics.topCalculators.length === 0 ? (
              <EmptyState
                title="Sin uso registrado todavía"
                description="Cuando los visitantes usen las calculadoras, aquí aparecerán las más consultadas."
                icon={ChartColumn}
              />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead scope="col">Calculadora</TableHead>
                    <TableHead scope="col" className="text-right">
                      Eventos
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.analytics.topCalculators.map((row) => (
                    <TableRow key={row.slug}>
                      <TableCell className="font-medium">{row.slug}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatNumber(row.count)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-h4">
              <Search aria-hidden="true" className="size-4" />
              Búsquedas populares
            </CardTitle>
            <CardDescription>
              Términos normalizados más frecuentes en el buscador del sitio.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {data.searches.top.length === 0 ? (
              <EmptyState
                title="Sin búsquedas registradas"
                description="Aún no hay consultas guardadas en los últimos 30 días."
                icon={Search}
              />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead scope="col">Término</TableHead>
                    <TableHead scope="col" className="text-right">
                      Veces
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.searches.top.map((row) => (
                    <TableRow key={row.normalized}>
                      <TableCell className="font-medium">{row.normalized}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatNumber(row.count)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-h4">
              <Activity aria-hidden="true" className="size-4" />
              Eventos de analítica por tipo
            </CardTitle>
            <CardDescription>
              Tipos registrados por <code>AnalyticsEvent</code> en los últimos 30
              días. Los eventos no incluyen datos financieros del usuario.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {data.analytics.byKind.length === 0 ? (
              <EmptyState
                title="Sin eventos registrados"
                description="Cuando el sitio reciba visitas o cálculos, aquí aparecerá el desglose por tipo de evento."
                icon={Activity}
              />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead scope="col">Tipo de evento</TableHead>
                    <TableHead scope="col" className="text-right">
                      Eventos
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.analytics.byKind.map((row) => (
                    <TableRow key={row.kind}>
                      <TableCell className="font-mono text-caption">{row.kind}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatNumber(row.count)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-h4">
              <Sparkles aria-hidden="true" className="size-4" />
              Trabajos de IA por estado
            </CardTitle>
            <CardDescription>
              Cola persistente <code>AIJob</code>. La IA solo produce borradores:
              la publicación siempre requiere aprobación humana.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="grid gap-2">
              {aiJobs.map((row) => {
                const status = aiJobStatusLabel(row.status);
                return (
                  <li
                    key={row.status}
                    className="flex items-center justify-between gap-2 rounded-md border border-border px-3 py-2"
                  >
                    <StatusBadge label={status.label} tone={status.tone} />
                    <span className="text-small font-medium tabular-nums">
                      {formatNumber(row.count)}
                    </span>
                  </li>
                );
              })}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-h4">
              <Gauge aria-hidden="true" className="size-4" />
              Estado del sistema
            </CardTitle>
            <CardDescription>
              Comprobación interna de la conexión a PostgreSQL y del worker de IA.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-3">
              <div className="flex items-center justify-between gap-3 rounded-md border border-border px-3 py-2">
                <dt className="text-small font-medium">Base de datos</dt>
                <dd>
                  {data.system.databaseOk ? (
                    <Badge variant="success" className="gap-1">
                      <CircleCheck aria-hidden="true" className="size-3.5" />
                      Conectada ({data.system.latencyMs} ms)
                    </Badge>
                  ) : (
                    <Badge variant="destructive" className="gap-1">
                      <CircleAlert aria-hidden="true" className="size-3.5" />
                      Sin respuesta
                    </Badge>
                  )}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3 rounded-md border border-border px-3 py-2">
                <dt className="text-small font-medium">Worker de IA</dt>
                <dd className="text-right">
                  {data.system.workerLastHeartbeatAt ? (
                    <div className="space-y-1">
                      <Badge variant={data.system.workerAlive ? "success" : "warning"}>
                        {data.system.workerAlive ? "Activo" : "Latido vencido"}
                      </Badge>
                      <p className="text-caption text-muted-foreground">
                        Último latido: {formatInstant(data.system.workerLastHeartbeatAt)}
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-1">
                      <Badge variant="secondary">Sin latido registrado</Badge>
                      <p className="text-caption text-muted-foreground">
                        El worker escribe <code>worker.lastHeartbeatAt</code> al
                        iniciar.
                      </p>
                    </div>
                  )}
                </dd>
              </div>
            </dl>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-h4">
            <Activity aria-hidden="true" className="size-4" />
            Actividad reciente
          </CardTitle>
          <CardDescription>
            Últimos eventos de auditoría (mutaciones del panel y eventos de
            autenticación).
          </CardDescription>
        </CardHeader>
        <CardContent>
          {data.recentAudit.length === 0 ? (
            <EmptyState
              title="Sin eventos de auditoría"
              description="Cuando se realice la primera mutación en el panel o un inicio de sesión, aparecerá aquí."
              icon={Activity}
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">Acción</TableHead>
                  <TableHead scope="col">Recurso</TableHead>
                  <TableHead scope="col">Actor</TableHead>
                  <TableHead scope="col">Fecha</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.recentAudit.map((entry) => (
                  <TableRow key={entry.id}>
                    <TableCell className="font-mono text-caption">
                      {entry.action}
                    </TableCell>
                    <TableCell>
                      {entry.resourceType}
                      {entry.resourceId ? (
                        <span className="text-muted-foreground">
                          {" "}
                          · {entry.resourceId.slice(0, 12)}
                        </span>
                      ) : null}
                    </TableCell>
                    <TableCell>
                      {entry.actorName ?? entry.actorEmail ?? "Sistema"}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <Link
                        href={`/admin/auditoria/${entry.id}`}
                        className="link text-small"
                      >
                        {formatInstant(entry.createdAt)}
                      </Link>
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
