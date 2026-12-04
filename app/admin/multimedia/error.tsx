"use client";

import { AdminErrorState } from "@/features/admin/components/admin-error-state";

/** Estado de error del segmento /admin/multimedia. */
export default function AdminError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <AdminErrorState
      error={error}
      reset={reset}
      title="No se pudo cargar la sección de biblioteca multimedia"
    />
  );
}
