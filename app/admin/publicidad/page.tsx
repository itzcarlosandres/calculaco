import type { Metadata } from "next";
import { Megaphone, TriangleAlert } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AdminPageHeader } from "@/features/admin/components/page-header";
import { requireAdminPermission } from "@/features/admin/lib/guard";
import {
  updateAdsGlobalConfigAction,
  updateAdPlacementAction,
} from "@/features/admin/growth/actions";
import {
  getAdsGlobalConfig,
  listAdPlacements,
} from "@/features/admin/growth/queries";
import { formatInstant } from "@/lib/format";

export const metadata: Metadata = { title: "Publicidad" };

export default async function AdminAdsPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  await requireAdminPermission("ads.manage");
  const [config, placements, params] = await Promise.all([
    getAdsGlobalConfig(),
    listAdPlacements(),
    searchParams,
  ]);

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Publicidad"
        eyebrow="Crecimiento"
        description={
          <>
            Administración de Google AdSense. Por defecto la publicidad está{" "}
            <strong>desactivada</strong>: no se carga ningún script de Google ni se
            muestra espacio publicitario hasta configurar Publisher ID, unidades y
            consentimiento.
          </>
        }
      />

      {params.ok && (
        <Alert variant="success">
          <AlertTitle>Cambios guardados</AlertTitle>
          <AlertDescription>La configuración de publicidad se actualizó.</AlertDescription>
        </Alert>
      )}
      {params.error && (
        <Alert variant="destructive">
          <AlertTitle>No se pudo guardar</AlertTitle>
          <AlertDescription>
            {params.error === "publisher_invalido"
              ? "Para activar la publicidad el Publisher ID debe tener el formato ca-pub-XXXXXXXXXXXXXXXX (16 dígitos)."
              : "Revisa los datos e inténtalo de nuevo."}
          </AlertDescription>
        </Alert>
      )}

      <Alert>
        <TriangleAlert aria-hidden="true" />
        <AlertTitle>Requisitos antes de activar AdSense</AlertTitle>
        <AlertDescription>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>Cuenta de AdSense aprobada y Publisher ID real.</li>
            <li>Unidades de anuncio creadas (identificadores de bloque).</li>
            <li>
              Consentimiento publicitario implementado. Para tráfico del Espacio Económico
              Europeo y Reino Unido se exige una <strong>CMP certificada por Google</strong>;
              el banner de consentimiento propio no cumple ese requisito.
            </li>
            <li>Políticas de Google: sin clics incentivados ni recargas artificiales.</li>
          </ul>
        </AlertDescription>
      </Alert>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <CardTitle>Configuración global</CardTitle>
          <div className="flex items-center gap-2">
            <Badge variant={config.enabled ? "success" : "outline"}>
              {config.enabled ? "Activada" : "Desactivada"}
            </Badge>
            <Badge variant={config.adsTxtConfigured ? "success" : "warning"}>
              ads.txt {config.adsTxtConfigured ? "configurado" : "vacío"}
            </Badge>
            <Badge variant="outline">consentimiento: {config.consentMode}</Badge>
          </div>
        </CardHeader>
        <CardContent>
          <form action={updateAdsGlobalConfigAction} className="space-y-4">
            <label className="flex min-h-11 items-center gap-2 text-small">
              <input
                type="checkbox"
                name="enabled"
                defaultChecked={config.enabled}
                className="size-4"
              />
              Activar publicidad en el sitio
            </label>
            <div className="space-y-2">
              <Label htmlFor="publisherId">Publisher ID</Label>
              <Input
                id="publisherId"
                name="publisherId"
                defaultValue={config.publisherId}
                placeholder="ca-pub-0000000000000000"
                autoComplete="off"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="adsTxtContent">Contenido de /ads.txt</Label>
              <textarea
                id="adsTxtContent"
                name="adsTxtContent"
                rows={4}
                className="w-full rounded-md border border-input bg-card p-3 font-mono text-small"
                placeholder="google.com, pub-0000000000000000, DIRECT, f08c47fec0942fa0"
              />
              <p className="text-caption text-muted-foreground">
                Se sirve en <code>/ads.txt</code> con <code>text/plain</code>. Si está vacío,
                la ruta responde 404.
              </p>
            </div>
            <Button type="submit">Guardar configuración</Button>
          </form>
        </CardContent>
      </Card>

      <section aria-labelledby="ubicaciones" className="space-y-4">
        <h2 id="ubicaciones" className="text-h2 font-semibold text-foreground">
          Ubicaciones publicitarias
        </h2>

        {placements.length === 0 ? (
          <Alert>
            <Megaphone aria-hidden="true" />
            <AlertTitle>Sin ubicaciones definidas</AlertTitle>
            <AlertDescription>
              El seed crea cinco ubicaciones desactivadas. Si no aparecen, vuelve a ejecutar
              el seed.
            </AlertDescription>
          </Alert>
        ) : (
          placements.map((placement) => (
            <Card key={placement.id}>
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
                <CardTitle className="text-h4">
                  {placement.name}{" "}
                  <span className="font-mono text-caption text-muted-foreground">
                    ({placement.key})
                  </span>
                </CardTitle>
                <div className="flex items-center gap-2">
                  <Badge variant={placement.isActive ? "success" : "outline"}>
                    {placement.isActive ? "Activa" : "Inactiva"}
                  </Badge>
                  <span className="text-caption text-muted-foreground">
                    {formatInstant(placement.updatedAt)}
                  </span>
                </div>
              </CardHeader>
              <CardContent>
                <form action={updateAdPlacementAction} className="grid gap-4 sm:grid-cols-2">
                  <input type="hidden" name="id" value={placement.id} />
                  <div className="space-y-2">
                    <Label htmlFor={`name-${placement.id}`}>Nombre</Label>
                    <Input
                      id={`name-${placement.id}`}
                      name="name"
                      defaultValue={placement.name}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor={`slot-${placement.id}`}>ID de bloque (ad slot)</Label>
                    <Input
                      id={`slot-${placement.id}`}
                      name="adSlotId"
                      defaultValue={placement.adSlotId ?? ""}
                      placeholder="1234567890"
                      autoComplete="off"
                    />
                  </div>
                  <div className="space-y-2 sm:col-span-2">
                    <Label htmlFor={`publisher-${placement.id}`}>
                      Publisher ID de la ubicación (opcional, hereda el global)
                    </Label>
                    <Input
                      id={`publisher-${placement.id}`}
                      name="publisherId"
                      defaultValue={placement.publisherId ?? ""}
                      placeholder="ca-pub-0000000000000000"
                      autoComplete="off"
                    />
                  </div>
                  <fieldset className="grid grid-cols-2 gap-2 sm:col-span-2">
                    <legend className="mb-2 text-small font-medium text-foreground">
                      Mostrar en
                    </legend>
                    <label className="flex min-h-11 items-center gap-2 text-small">
                      <input
                        type="checkbox"
                        name="isActive"
                        defaultChecked={placement.isActive}
                        className="size-4"
                      />
                      Ubicación activa
                    </label>
                    <label className="flex min-h-11 items-center gap-2 text-small">
                      <input
                        type="checkbox"
                        name="showOnHome"
                        defaultChecked={placement.showOnHome}
                        className="size-4"
                      />
                      Inicio
                    </label>
                    <label className="flex min-h-11 items-center gap-2 text-small">
                      <input
                        type="checkbox"
                        name="showOnCalculators"
                        defaultChecked={placement.showOnCalculators}
                        className="size-4"
                      />
                      Calculadoras
                    </label>
                    <label className="flex min-h-11 items-center gap-2 text-small">
                      <input
                        type="checkbox"
                        name="showOnArticles"
                        defaultChecked={placement.showOnArticles}
                        className="size-4"
                      />
                      Artículos
                    </label>
                  </fieldset>
                  <div className="sm:col-span-2">
                    <Button type="submit" variant="outline">
                      Guardar ubicación
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          ))
        )}
      </section>
    </div>
  );
}
