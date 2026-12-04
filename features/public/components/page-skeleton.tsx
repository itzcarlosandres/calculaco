import { Container } from "@/components/layout/container";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * Esqueleto de carga compartido por las rutas dinámicas del sitio público.
 * Reserva las mismas alturas que el contenido final para evitar CLS.
 */
export function PageSkeleton({
  withGrid = true,
  withSidebar = false,
}: {
  withGrid?: boolean;
  withSidebar?: boolean;
}) {
  return (
    <Container className="py-10 sm:py-14">
      <div className="flex items-center gap-2" aria-hidden="true">
        <Skeleton className="h-4 w-16" />
        <Skeleton className="h-4 w-16" />
      </div>

      <div className="mt-6 max-w-3xl space-y-4" aria-hidden="true">
        <Skeleton className="h-12 w-4/5" />
        <Skeleton className="h-5 w-full" />
        <Skeleton className="h-5 w-2/3" />
      </div>

      <p className="sr-only" role="status">
        Cargando contenido…
      </p>

      {withGrid ? (
        <div
          className={
            withSidebar
              ? "mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
              : "mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
          }
          aria-hidden="true"
        >
          {Array.from({ length: 6 }, (_, index) => (
            <div
              key={index}
              className="rounded-xl border border-border bg-card p-5"
            >
              <Skeleton className="h-5 w-24" />
              <Skeleton className="mt-4 h-6 w-full" />
              <Skeleton className="mt-2 h-4 w-5/6" />
              <Skeleton className="mt-2 h-4 w-2/3" />
              <Skeleton className="mt-6 h-4 w-28" />
            </div>
          ))}
        </div>
      ) : null}
    </Container>
  );
}
