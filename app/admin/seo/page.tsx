import type { Metadata } from "next";
import { Search } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AdminPageHeader } from "@/features/admin/components/page-header";
import { EmptyState } from "@/features/admin/components/empty-state";
import { requireAdminPermission } from "@/features/admin/lib/guard";
import { updateSeoSettingAction } from "@/features/admin/growth/actions";
import { listSeoSettings } from "@/features/admin/growth/queries";
import { formatInstant } from "@/lib/format";

export const metadata: Metadata = { title: "SEO" };

const CHANGE_FREQUENCIES = [
  "always",
  "hourly",
  "daily",
  "weekly",
  "monthly",
  "yearly",
  "never",
] as const;

export default async function AdminSeoPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  await requireAdminPermission("seo.manage");
  const [settings, params] = await Promise.all([listSeoSettings(), searchParams]);

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="SEO"
        eyebrow="Crecimiento"
        description={
          <>
            Sobrescrituras de metadatos por ruta. Las páginas sin registro usan los
            metadatos por defecto de la aplicación. El <code>sitemap.xml</code> y el{" "}
            <code>robots.txt</code> se generan automáticamente y excluyen el panel, la API y
            la búsqueda interna.
          </>
        }
      />

      {params.ok && (
        <Alert variant="success">
          <AlertTitle>Cambios guardados</AlertTitle>
          <AlertDescription>La configuración SEO se actualizó y se revalidó la ruta.</AlertDescription>
        </Alert>
      )}
      {params.error && (
        <Alert variant="destructive">
          <AlertTitle>No se pudo guardar</AlertTitle>
          <AlertDescription>
            {params.error === "datos_invalidos"
              ? "Revisa los campos: el alcance debe empezar con «/» y la prioridad estar entre 0 y 1."
              : "Ocurrió un error al guardar. Inténtalo de nuevo."}
          </AlertDescription>
        </Alert>
      )}

      <Alert>
        <Search aria-hidden="true" />
        <AlertTitle>Google Search Console</AlertTitle>
        <AlertDescription>
          La verificación por metaetiqueta es configurable, pero la integración con la API
          (consultas, cobertura e inspección de URLs) requiere credenciales OAuth o una
          cuenta de servicio. Sin ellas, el sitio no lee datos de Search Console: no se
          muestran cifras simuladas.
        </AlertDescription>
      </Alert>

      <Card>
        <CardHeader>
          <CardTitle>Añadir o actualizar un alcance</CardTitle>
        </CardHeader>
        <CardContent>
          <form action={updateSeoSettingAction} className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="new-scope">Ruta o alcance</Label>
              <Input id="new-scope" name="scope" placeholder="/calculadoras/iva" required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="new-title">Título SEO</Label>
              <Input id="new-title" name="title" placeholder="Calculadora de IVA en Colombia" />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="new-description">Metadescripción</Label>
              <Input
                id="new-description"
                name="description"
                placeholder="Calcula el IVA de cualquier valor…"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="new-priority">Prioridad del sitemap (0–1)</Label>
              <Input id="new-priority" name="priority" inputMode="decimal" placeholder="0.8" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="new-frequency">Frecuencia de cambio</Label>
              <select
                id="new-frequency"
                name="changeFrequency"
                className="h-11 w-full rounded-md border border-input bg-card px-3 text-body"
                defaultValue="monthly"
              >
                {CHANGE_FREQUENCIES.map((frequency) => (
                  <option key={frequency} value={frequency}>
                    {frequency}
                  </option>
                ))}
              </select>
            </div>
            <label className="flex min-h-11 items-center gap-2 text-small">
              <input type="checkbox" name="noindex" className="size-4" />
              Excluir del índice (noindex)
            </label>
            <div className="sm:col-span-2">
              <Button type="submit">Guardar alcance</Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {settings.length === 0 ? (
        <EmptyState
          title="Sin sobrescrituras SEO"
          description="Aún no hay rutas con metadatos personalizados. Se usan los valores por defecto de cada página."
          icon={Search}
        />
      ) : (
        <div className="space-y-4">
          {settings.map((setting) => (
            <Card key={setting.id}>
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
                <CardTitle className="font-mono text-h4">{setting.scope}</CardTitle>
                <div className="flex items-center gap-2">
                  {setting.noindex && <Badge variant="warning">noindex</Badge>}
                  <span className="text-caption text-muted-foreground">
                    Actualizado {formatInstant(setting.updatedAt)}
                  </span>
                </div>
              </CardHeader>
              <CardContent>
                <form action={updateSeoSettingAction} className="grid gap-4 sm:grid-cols-2">
                  <input type="hidden" name="scope" value={setting.scope} />
                  <div className="space-y-2">
                    <Label htmlFor={`title-${setting.id}`}>Título SEO</Label>
                    <Input
                      id={`title-${setting.id}`}
                      name="title"
                      defaultValue={setting.title ?? ""}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor={`canonical-${setting.id}`}>Canonical</Label>
                    <Input
                      id={`canonical-${setting.id}`}
                      name="canonicalUrl"
                      defaultValue={setting.canonicalUrl ?? ""}
                      placeholder="https://calculaco.co/ruta"
                    />
                  </div>
                  <div className="space-y-2 sm:col-span-2">
                    <Label htmlFor={`description-${setting.id}`}>Metadescripción</Label>
                    <Input
                      id={`description-${setting.id}`}
                      name="description"
                      defaultValue={setting.description ?? ""}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor={`priority-${setting.id}`}>Prioridad (0–1)</Label>
                    <Input
                      id={`priority-${setting.id}`}
                      name="priority"
                      inputMode="decimal"
                      defaultValue={setting.priority ?? ""}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor={`frequency-${setting.id}`}>Frecuencia</Label>
                    <select
                      id={`frequency-${setting.id}`}
                      name="changeFrequency"
                      className="h-11 w-full rounded-md border border-input bg-card px-3 text-body"
                      defaultValue={setting.changeFrequency ?? "monthly"}
                    >
                      {CHANGE_FREQUENCIES.map((frequency) => (
                        <option key={frequency} value={frequency}>
                          {frequency}
                        </option>
                      ))}
                    </select>
                  </div>
                  <label className="flex min-h-11 items-center gap-2 text-small">
                    <input
                      type="checkbox"
                      name="noindex"
                      defaultChecked={setting.noindex}
                      className="size-4"
                    />
                    Excluir del índice
                  </label>
                  <div className="sm:col-span-2">
                    <Button type="submit" variant="outline">
                      Guardar cambios
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
