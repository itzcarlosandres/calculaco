import type { Metadata } from "next";
import Link from "next/link";
import {
  Activity,
  CircleAlert,
  CircleCheck,
  ListChecks,
  Settings,
  Sparkles,
  Wallet,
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
import { Progress } from "@/components/ui/progress";
import { AdminPageHeader } from "@/features/admin/components/page-header";
import { StatusBadge } from "@/features/admin/components/status-badge";
import { formatUsd } from "@/features/admin/format";
import { getAiDashboardData } from "@/features/ai/queries";
import { formatDateTime, formatRelativeAge } from "@/features/ai/format";
import { providerStatusLabel } from "@/features/ai/status";
import { formatInstant } from "@/lib/format";

export const metadata: Metadata = {
  title: "Resumen de IA",
};

function BudgetBar({
  label,
  spent,
  budget,
}: {
  label: string;
  spent: number;
  budget: number | null;
}) {
  const percent =
    budget !== null && budget > 0
      ? Math.min(100, Math.round((spent / budget) * 100))
      : null;

  return (
    <div className="grid gap-2">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-small font-medium text-foreground">{label}</p>
        <p className="text-small tabular-nums text-muted-foreground">
          {formatUsd(spent, 4)}
          {budget === null ? " / sin límite" : ` / ${formatUsd(budget, 2)}`}
        </p>
      </div>
      {percent === null ? (
        <p className="text-caption text-muted-foreground">
          Sin presupuesto configurado para este periodo.
        </p>
      ) : (
        <Progress
          value={percent}
          aria-label={`${label}: ${percent}% consumido`}
        />
      )}
    </div>
  );
}

export default async function AiDashboardPage() {
  const data = await getAiDashboardData();
  const status = providerStatusLabel(data.provider);

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Inteligencia artificial"
        eyebrow="Resumen"
        description={
          <>
            Estado real del proveedor, del presupuesto y de la cola persistente.
            La IA solo redacta borradores en revisión: nunca calcula ni publica.
            Datos de {formatInstant(new Date())} (America/Bogota).
          </>
        }
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/admin/ia/configuracion">
                <Settings aria-hidden="true" className="size-4" />
                Configuración
              </Link>
            </Button>
            <Button asChild>
              <Link href="/admin/ia/estudio">
                <Sparkles aria-hidden="true" className="size-4" />
                AI Studio
              </Link>
            </Button>
          </>
        }
      />

      {!data.provider ? (
        <Alert variant="destructive">
          <AlertTitle>El proveedor de IA no está inicializado</AlertTitle>
          <AlertDescription>
            No existe la fila <code>AIProvider</code> con clave{" "}
            <code>deepseek</code>. Ejecuta <code>pnpm db:seed</code> y vuelve a
            esta página. No se simulan datos ni conexiones.
          </AlertDescription>
        </Alert>
      ) : (
        <div className="grid gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-h4">
                <Settings aria-hidden="true" className="size-4" />
                Proveedor de IA
              </CardTitle>
              <CardDescription>
                Configuración guardada en <code>AIProvider</code>. La API key se
                muestra solo enmascarada.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <StatusBadge label={status.label} tone={status.tone} />
                <p className="text-small text-muted-foreground">
                  {data.provider.name} · {data.provider.model}
                </p>
              </div>
              <p className="text-small text-muted-foreground">
                {status.description}
              </p>

              <dl className="grid gap-2 text-small sm:grid-cols-2">
                <div className="rounded-md border border-border px-3 py-2">
                  <dt className="text-caption text-muted-foreground">URL base</dt>
                  <dd className="break-all font-medium">{data.provider.baseUrl}</dd>
                </div>
                <div className="rounded-md border border-border px-3 py-2">
                  <dt className="text-caption text-muted-foreground">API key</dt>
                  <dd className="font-medium">
                    {data.provider.apiKeyMasked ??
                      (data.provider.hasApiKey ? "Configurada" : "No configurada")}
                  </dd>
                </div>
                <div className="rounded-md border border-border px-3 py-2">
                  <dt className="text-caption text-muted-foreground">
                    Última prueba de conexión
                  </dt>
                  <dd className="font-medium">
                    {data.provider.lastCheckAt
                      ? `${data.provider.lastCheckOk ? "Correcta" : "Fallida"} · ${formatDateTime(data.provider.lastCheckAt)}`
                      : "Sin comprobaciones"}
                  </dd>
                </div>
                <div className="rounded-md border border-border px-3 py-2">
                  <dt className="text-caption text-muted-foreground">
                    Modelo / límites
                  </dt>
                  <dd className="font-medium">
                    {data.provider.model} · {data.provider.maxTokens} tokens ·{" "}
                    {data.provider.timeoutMs} ms · {data.provider.maxRetries}{" "}
                    reintentos
                  </dd>
                </div>
              </dl>

              {data.provider.lastCheckMessage ? (
                <p className="rounded-md bg-muted px-3 py-2 text-small text-muted-foreground">
                  {data.provider.lastCheckMessage}
                </p>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-h4">
                <Activity aria-hidden="true" className="size-4" />
                Worker de IA
              </CardTitle>
              <CardDescription>
                Proceso independiente <code>pnpm worker</code>. Escribe su latido
                cada 30 s para <code>/api/health</code>.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3">
              {data.heartbeat.at ? (
                <>
                  <Badge
                    variant={data.heartbeat.alive ? "success" : "warning"}
                    className="gap-1"
                  >
                    {data.heartbeat.alive ? (
                      <CircleCheck aria-hidden="true" className="size-3.5" />
                    ) : (
                      <CircleAlert aria-hidden="true" className="size-3.5" />
                    )}
                    {data.heartbeat.alive ? "Activo" : "Latido vencido"}
                  </Badge>
                  <p className="text-small text-muted-foreground">
                    Último latido {formatRelativeAge(data.heartbeat.ageMs)} (
                    {formatDateTime(data.heartbeat.at)}).
                  </p>
                </>
              ) : (
                <Badge variant="secondary">Sin latido registrado</Badge>
              )}
              <p className="text-caption text-muted-foreground">
                Si el worker no está en ejecución, los trabajos permanecen en
                cola; no se marcan como fallidos.
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-h4">
              <Wallet aria-hidden="true" className="size-4" />
              Presupuesto de IA
            </CardTitle>
            <CardDescription>
              Suma de <code>AIUsage.costUsd</code> del día y del mes civiles de
              Colombia.{" "}
              {data.pricing
                ? "Hay tarifa de referencia configurada."
                : "Sin tarifa de referencia: el costo registrado es 0 (no se inventan precios)."}
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-5">
            {data.budget ? (
              <>
                <BudgetBar
                  label="Gasto de hoy"
                  spent={data.budget.dailySpentUsd}
                  budget={data.budget.dailyBudgetUsd}
                />
                <BudgetBar
                  label="Gasto del mes"
                  spent={data.budget.monthlySpentUsd}
                  budget={data.budget.monthlyBudgetUsd}
                />
                <p className="text-small text-muted-foreground">
                  {data.budget.allowed
                    ? "Dentro del presupuesto configurado."
                    : data.budget.message}
                </p>
              </>
            ) : (
              <p className="text-small text-muted-foreground">
                Sin proveedor inicializado no hay presupuesto que evaluar.
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-h4">
              <ListChecks aria-hidden="true" className="size-4" />
              Cola de generación
            </CardTitle>
            <CardDescription>
              Estado actual de <code>AIJob</code>: claim atómico con{" "}
              <code>FOR UPDATE SKIP LOCKED</code>.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3">
            <ul className="grid gap-2">
              {[
                { key: "QUEUED", label: "En cola", value: data.queue.queued, tone: "info" as const },
                { key: "RUNNING", label: "En ejecución", value: data.queue.running, tone: "warning" as const },
                { key: "COMPLETED", label: "Completados", value: data.queue.completed, tone: "success" as const },
                { key: "FAILED", label: "Fallidos", value: data.queue.failed, tone: "destructive" as const },
                { key: "CANCELLED", label: "Cancelados", value: data.queue.cancelled, tone: "secondary" as const },
              ].map((row) => (
                <li
                  key={row.key}
                  className="flex items-center justify-between gap-3 rounded-md border border-border px-3 py-2"
                >
                  <StatusBadge label={row.label} tone={row.tone} />
                  <span className="text-small font-medium tabular-nums">
                    {row.value}
                  </span>
                </li>
              ))}
            </ul>
            <Button asChild variant="outline" className="w-fit">
              <Link href="/admin/ia/cola">Abrir la cola</Link>
            </Button>
          </CardContent>
        </Card>
      </div>

      <Alert variant="info">
        <AlertTitle>Cómo funciona la generación</AlertTitle>
        <AlertDescription>
          <ol className="list-decimal space-y-1 pl-5">
            <li>
              Encola un trabajo desde el AI Studio o la generación masiva
              (permiso <code>ai.generate</code>).
            </li>
            <li>
              El worker lo reclama, comprueba el presupuesto y llama al proveedor
              con la plantilla editorial correspondiente.
            </li>
            <li>
              La salida se sanitiza y se guarda como artículo en{" "}
              <code>PENDING_REVIEW</code> con su revisión. Nunca se publica
              automáticamente.
            </li>
          </ol>
        </AlertDescription>
      </Alert>
    </div>
  );
}
