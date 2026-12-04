import type { Metadata } from "next";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { AdminPageHeader } from "@/features/admin/components/page-header";
import { StatusBadge } from "@/features/admin/components/status-badge";
import { formatUsd } from "@/features/admin/format";
import { requireAdminPermission, userCan } from "@/features/admin/lib/guard";
import { formatDateTime } from "@/features/ai/format";
import { ProviderSettingsForm } from "@/features/ai/components/provider-settings-form";
import { getAiProviderConfigPageData } from "@/features/ai/queries";
import { providerStatusLabel } from "@/features/ai/status";

export const metadata: Metadata = {
  title: "Configuración de IA",
};

export default async function AiProviderConfigPage() {
  const user = await requireAdminPermission("ai.view");
  const canManage = userCan(user, "ai.manage");
  const data = await getAiProviderConfigPageData();
  const status = providerStatusLabel(data.provider);

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Configuración del proveedor"
        eyebrow="IA"
        description={
          <>
            Endpoint, modelo, límites y presupuestos. La API key se cifra con
            AES-256-GCM y nunca viaja al navegador: la UI solo muestra{" "}
            <code>****1234</code>.
            {canManage
              ? ""
              : " Tu rol puede consultar la configuración, pero no modificarla."}
          </>
        }
      />

      {!data.provider ? (
        <Alert variant="destructive">
          <AlertTitle>Proveedor de IA no inicializado</AlertTitle>
          <AlertDescription>
            No existe la fila <code>AIProvider</code> con clave{" "}
            <code>deepseek</code>. Ejecuta <code>pnpm db:seed</code> antes de
            configurar la integración.
          </AlertDescription>
        </Alert>
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle className="text-h4">Estado actual</CardTitle>
                <CardDescription>
                  {data.provider.name} · modelo {data.provider.model}
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge label={status.label} tone={status.tone} />
                  <span className="text-small text-muted-foreground">
                    {status.description}
                  </span>
                </div>
                <dl className="grid gap-2 text-small sm:grid-cols-2">
                  <div>
                    <dt className="text-caption text-muted-foreground">
                      API key
                    </dt>
                    <dd className="font-medium">
                      {data.provider.apiKeyMasked ?? "No configurada"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-caption text-muted-foreground">
                      Última comprobación
                    </dt>
                    <dd className="font-medium">
                      {data.provider.lastCheckAt
                        ? `${data.provider.lastCheckOk ? "Correcta" : "Fallida"} · ${formatDateTime(data.provider.lastCheckAt)}`
                        : "Sin comprobaciones"}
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
                <CardTitle className="text-h4">Gasto registrado</CardTitle>
                <CardDescription>
                  {data.pricing
                    ? "Costo calculado con la tarifa de referencia configurada."
                    : "Sin tarifa de referencia configurada: el costo registrado es 0."}
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-3 text-small">
                {data.budget ? (
                  <>
                    <div className="flex items-baseline justify-between gap-2">
                      <span>Hoy</span>
                      <span className="font-medium tabular-nums">
                        {formatUsd(data.budget.dailySpentUsd, 4)}
                        {data.budget.dailyBudgetUsd === null
                          ? " / sin límite"
                          : ` / ${formatUsd(data.budget.dailyBudgetUsd, 2)}`}
                      </span>
                    </div>
                    <div className="flex items-baseline justify-between gap-2">
                      <span>Mes</span>
                      <span className="font-medium tabular-nums">
                        {formatUsd(data.budget.monthlySpentUsd, 4)}
                        {data.budget.monthlyBudgetUsd === null
                          ? " / sin límite"
                          : ` / ${formatUsd(data.budget.monthlyBudgetUsd, 2)}`}
                      </span>
                    </div>
                    <p className="text-muted-foreground">{data.budget.message}</p>
                  </>
                ) : (
                  <p className="text-muted-foreground">Sin presupuesto evaluado.</p>
                )}
              </CardContent>
            </Card>
          </div>

          {canManage ? (
            <Card>
              <CardHeader>
                <CardTitle className="text-h4">Parámetros del proveedor</CardTitle>
                <CardDescription>
                  Los cambios se auditan en <code>AuditLog</code>. Cambiar la
                  configuración invalida la última prueba de conexión.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ProviderSettingsForm provider={data.provider} pricing={data.pricing} />
              </CardContent>
            </Card>
          ) : (
            <Alert variant="warning">
              <AlertTitle>Acceso de solo lectura</AlertTitle>
              <AlertDescription>
                Necesitas el permiso <code>ai.manage</code> para modificar la
                configuración del proveedor. Puedes consultar el estado, pero no
                guardar cambios ni probar la conexión.
              </AlertDescription>
            </Alert>
          )}
        </>
      )}
    </div>
  );
}
