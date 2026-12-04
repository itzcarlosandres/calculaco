import type { Metadata } from "next";
import Link from "next/link";
import { Activity, ChartColumn, Search, TriangleAlert } from "lucide-react";

import { Badge } from "@/components/ui/badge";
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
import { requireAdminPermission } from "@/features/admin/lib/guard";
import { getAnalyticsOverview } from "@/features/admin/growth/queries";
import { formatNumber } from "@/lib/format";

export const metadata: Metadata = { title: "Analíticas" };

const KIND_LABELS: Record<string, string> = {
  calculator_run: "Cálculos realizados",
  calculator_blocked: "Cálculos bloqueados",
  search: "Búsquedas",
  page_view: "Vistas de página",
};

export default async function AdminAnalyticsPage() {
  await requireAdminPermission("analytics.view");
  const overview = await getAnalyticsOverview();

  const blockedRatio =
    overview.totalRuns > 0
      ? `${((overview.blockedRuns / overview.totalRuns) * 100).toFixed(1)} %`
      : "—";

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Analíticas"
        eyebrow="Crecimiento"
        description={
          <>
            Métricas internas calculadas con datos reales de esta instalación. No incluyen
            salarios, deudas ni ingresos introducidos por los visitantes: solo el uso
            agregado de las herramientas.
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-small text-muted-foreground">
              Eventos registrados
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-semibold tabular-nums">
              {formatNumber(overview.totalEvents)}
            </p>
            <p className="mt-1 text-caption text-muted-foreground">
              {formatNumber(overview.eventsLast7Days)} en los últimos 7 días
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-small text-muted-foreground">
              Cálculos realizados
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-semibold tabular-nums">
              {formatNumber(overview.totalRuns)}
            </p>
            <p className="mt-1 text-caption text-muted-foreground">
              {formatNumber(overview.blockedRuns)} bloqueados por parámetros pendientes
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-small text-muted-foreground">
              Tasa de bloqueo
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="flex items-center gap-2 text-3xl font-semibold tabular-nums">
              {blockedRatio}
              {overview.blockedRuns > 0 && (
                <TriangleAlert aria-hidden="true" className="size-5 text-warning" />
              )}
            </p>
            <p className="mt-1 text-caption text-muted-foreground">
              Porcentaje de cálculos sin resultado por falta de dato verificado
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-small text-muted-foreground">
              Búsquedas registradas
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-semibold tabular-nums">
              {formatNumber(
                overview.topSearches.reduce((total, item) => total + item.count, 0),
              )}
            </p>
            <p className="mt-1 text-caption text-muted-foreground">
              Términos normalizados, sin datos personales
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Activity aria-hidden="true" className="size-4" />
              Eventos por tipo
            </CardTitle>
          </CardHeader>
          <CardContent>
            {overview.byKind.length === 0 ? (
              <p className="text-small text-muted-foreground">
                Aún no hay eventos registrados. Se generan al usar las calculadoras y el
                buscador.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead scope="col">Tipo</TableHead>
                    <TableHead scope="col" className="text-right">
                      Eventos
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {overview.byKind.map((item) => (
                    <TableRow key={item.kind}>
                      <TableCell>{KIND_LABELS[item.kind] ?? item.kind}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatNumber(item.count)}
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
            <CardTitle className="flex items-center gap-2">
              <ChartColumn aria-hidden="true" className="size-4" />
              Herramientas más utilizadas
            </CardTitle>
          </CardHeader>
          <CardContent>
            {overview.topCalculators.length === 0 ? (
              <p className="text-small text-muted-foreground">
                Todavía no hay cálculos registrados.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead scope="col">Calculadora</TableHead>
                    <TableHead scope="col" className="text-right">
                      Usos
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {overview.topCalculators.map((item) => (
                    <TableRow key={item.slug}>
                      <TableCell>
                        <Link
                          href={`/admin/calculadoras/${item.slug}`}
                          className="text-primary underline-offset-4 hover:underline"
                        >
                          {item.name ?? item.slug}
                        </Link>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatNumber(item.count)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Search aria-hidden="true" className="size-4" />
            Búsquedas más frecuentes
          </CardTitle>
        </CardHeader>
        <CardContent>
          {overview.topSearches.length === 0 ? (
            <EmptyState
              title="Sin búsquedas registradas"
              description="Las búsquedas internas se registran de forma anónima para saber qué herramientas faltan o no se encuentran."
              icon={Search}
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">Término</TableHead>
                  <TableHead scope="col" className="text-right">
                    Búsquedas
                  </TableHead>
                  <TableHead scope="col" className="text-right">
                    Última vez
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {overview.topSearches.map((item) => (
                  <TableRow key={item.query}>
                    <TableCell className="font-mono text-small">{item.query}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatNumber(item.count)}
                    </TableCell>
                    <TableCell className="text-right text-caption text-muted-foreground">
                      {item.lastAt.toISOString().slice(0, 10)}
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
          <CardTitle>Analítica externa</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-small text-muted-foreground">
          <p>
            Google Analytics 4 permanece desactivado hasta configurar un ID de medición y
            obtener consentimiento del visitante. No se envía ningún evento con importes,
            salarios o deudas a plataformas externas.
          </p>
          <Badge variant="outline">GA4: no configurado</Badge>
        </CardContent>
      </Card>
    </div>
  );
}
