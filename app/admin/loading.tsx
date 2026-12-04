import { Skeleton } from "@/components/ui/skeleton";

/**
 * Estado de carga del panel: mantiene la estructura de la página para evitar
 * saltos de diseño (CLS) mientras el servidor resuelve la sesión y los datos.
 */
export default function AdminLoading() {
  return (
    <div className="space-y-6" role="status" aria-live="polite">
      <span className="sr-only">Cargando la sección del panel…</span>
      <div className="space-y-2 border-b border-border pb-5">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-4 w-full max-w-2xl" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <Skeleton key={index} className="h-28 w-full" />
        ))}
      </div>
      <Skeleton className="h-64 w-full" />
    </div>
  );
}
