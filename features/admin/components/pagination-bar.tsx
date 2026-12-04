import Link from "next/link";

import { Button } from "@/components/ui/button";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
} from "@/components/ui/pagination";
import { formatNumber } from "@/lib/format";

/**
 * Paginación por `searchParams`: enlaces de servidor que preservan los filtros
 * activos y nunca generan URLs con parámetros vacíos.
 */
export type PaginationBarProps = {
  basePath: string;
  page: number;
  pageSize: number;
  total: number;
  /** Filtros actuales sin la página (`q`, `estado`, `categoria`…). */
  filters?: Record<string, string | undefined>;
};

function buildHref(
  basePath: string,
  targetPage: number,
  filters: Record<string, string | undefined>,
): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value) params.set(key, value);
  }
  if (targetPage > 1) params.set("page", String(targetPage));
  const query = params.toString();
  return query ? `${basePath}?${query}` : basePath;
}

export function PaginationBar({
  basePath,
  page,
  pageSize,
  total,
  filters = {},
}: PaginationBarProps) {
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(Math.max(1, page), pageCount);
  const from = (current - 1) * pageSize + 1;
  const to = Math.min(current * pageSize, total);

  if (total === 0) return null;

  return (
    <div className="flex flex-col items-center gap-2 py-2">
      <p className="text-small text-muted-foreground" aria-live="polite">
        {`Mostrando ${formatNumber(from)}–${formatNumber(to)} de ${formatNumber(total)} registros`}
      </p>
      <Pagination>
        <PaginationContent>
          <PaginationItem>
            {current > 1 ? (
              <Button asChild variant="ghost" size="sm">
                <Link href={buildHref(basePath, current - 1, filters)}>
                  Anterior
                </Link>
              </Button>
            ) : (
              <span
                aria-disabled="true"
                className="inline-flex h-9 items-center rounded-md px-3 text-small text-muted-foreground opacity-50"
              >
                Anterior
              </span>
            )}
          </PaginationItem>
          <PaginationItem>
            <PaginationLink isActive aria-current="page" className="pointer-events-none">
              {current}
            </PaginationLink>
          </PaginationItem>
          <PaginationItem>
            <span className="inline-flex h-9 items-center px-2 text-small text-muted-foreground">
              de {pageCount}
            </span>
          </PaginationItem>
          <PaginationItem>
            {current < pageCount ? (
              <Button asChild variant="ghost" size="sm">
                <Link href={buildHref(basePath, current + 1, filters)}>
                  Siguiente
                </Link>
              </Button>
            ) : (
              <span
                aria-disabled="true"
                className="inline-flex h-9 items-center rounded-md px-3 text-small text-muted-foreground opacity-50"
              >
                Siguiente
              </span>
            )}
          </PaginationItem>
        </PaginationContent>
      </Pagination>
    </div>
  );
}
