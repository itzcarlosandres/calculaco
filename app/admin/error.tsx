"use client";

import * as React from "react";
import Link from "next/link";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

/**
 * Frontera de error del panel. Muestra un mensaje amable, permite reintentar el
 * render y ofrece volver al dashboard. No expone detalles internos en producción.
 */
export default function AdminError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  React.useEffect(() => {
    // El error ya se registró en el servidor; aquí solo se deja traza en consola.
    if (process.env.NODE_ENV !== "production") {
      console.error(error);
    }
  }, [error]);

  return (
    <div className="mx-auto max-w-2xl space-y-4 py-10">
      <Card>
        <CardHeader>
          <CardTitle className="text-h3">Algo salió mal en esta sección</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <Alert variant="destructive">
            <AlertTitle>No fue posible cargar la página</AlertTitle>
            <AlertDescription>
              Ocurrió un error al consultar los datos del panel. Puedes reintentar;
              si persiste, revisa los registros del servidor.
              {error.digest ? (
                <span className="mt-2 block font-mono text-caption">
                  Referencia: {error.digest}
                </span>
              ) : null}
            </AlertDescription>
          </Alert>
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={reset}>
              Reintentar
            </Button>
            <Button asChild variant="outline">
              <Link href="/admin">Volver al dashboard</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
