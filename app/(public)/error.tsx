"use client";

import { useEffect } from "react";
import Link from "next/link";
import { RotateCcw, TriangleAlert } from "lucide-react";

import { Container } from "@/components/layout/container";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Límite de error del sitio público (Next 16: `error` + `retry`).
 *
 * El layout público (header y footer) sigue montado; aquí solo se muestra el
 * contenido de recuperación. No se exponen detalles internos del error en
 * producción: solo el identificador (`digest`) para correlacionar con logs.
 */
export default function PublicError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    // El logging de servidor ya registra el error; aquí se deja rastro en consola.
    console.error("Error en una página pública de CalculaCO", error);
  }, [error]);

  return (
    <Container size="narrow" className="py-16 sm:py-24">
      <Badge variant="destructive" className="gap-1.5">
        <TriangleAlert aria-hidden="true" className="size-4" />
        Error inesperado
      </Badge>

      <h1 className="mt-4 text-h1 text-balance font-bold tracking-tight text-foreground">
        No pudimos cargar esta página
      </h1>
      <p className="mt-3 max-w-prose text-lead text-pretty text-muted-foreground">
        Ocurrió un problema al consultar el contenido. Puedes reintentar; si
        persiste, revisa las calculadoras publicadas o escríbenos para
        reportarlo.
      </p>

      {error.digest ? (
        <p className="mt-3 text-caption text-muted-foreground">
          Identificador del error: <code>{error.digest}</code>
        </p>
      ) : null}

      <div className="mt-8 flex flex-wrap items-center gap-3">
        <Button type="button" size="lg" onClick={() => retry()}>
          <RotateCcw aria-hidden="true" />
          Reintentar
        </Button>
        <Link
          href="/calculadoras"
          className={cn(buttonVariants({ variant: "outline", size: "lg" }))}
        >
          Ver calculadoras
        </Link>
        <Link
          href="/contacto"
          className={cn(buttonVariants({ variant: "ghost", size: "lg" }))}
        >
          Reportar el problema
        </Link>
      </div>
    </Container>
  );
}
