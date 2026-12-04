import Link from "next/link";

import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import { ArticleCard } from "@/features/articles/components/article-card";
import { buildPageHref, paginationWindow } from "@/features/articles/pagination";
import { EmptyState } from "@/features/public/components/empty-state";
import type { ArticleIndex } from "@/services/public/content.service";

export type { ArticleIndex };

/**
 * Motor de listado compartido por `/blog` y `/guias`: encabezado editorial,
 * rejilla de tarjetas, estado vacío y paginación indexable.
 */
export function ArticleIndexView({
  title,
  description,
  eyebrow,
  articles,
  pagination,
  basePath,
  emptyTitle = "Todavía no hay artículos publicados",
  emptyDescription,
  headingLevel = "h1",
  outOfRange = false,
}: {
  title: string;
  description: string;
  eyebrow?: string;
  articles: ArticleIndex["articles"];
  pagination: ArticleIndex["pagination"];
  basePath: string;
  emptyTitle?: string;
  emptyDescription: string;
  headingLevel?: "h1" | "h2";
  /** La página solicitada no existe: estado vacío honesto y sin paginación. */
  outOfRange?: boolean;
}) {
  const Heading = headingLevel;
  const showPagination = pagination.totalPages > 1 && !outOfRange;

  return (
    <>
      <header className="max-w-3xl">
        {eyebrow ? (
          <p className="text-caption font-semibold tracking-wide text-muted-foreground uppercase">
            {eyebrow}
          </p>
        ) : null}
        <Heading className="mt-2 text-h1 text-balance font-bold tracking-tight text-foreground">
          {title}
        </Heading>
        <p className="mt-3 text-body text-pretty text-muted-foreground">
          {description}
        </p>
      </header>

      <div className="mt-8">
        {!outOfRange && articles.length > 0 ? (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {articles.map((article) => (
              <li key={article.slug} className="h-full">
                <ArticleCard article={article} headingLevel="h2" />
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title={emptyTitle} description={emptyDescription}>
            <Link
              href={basePath}
              className="text-small font-medium text-primary underline-offset-4 hover:underline"
            >
              Volver a la primera página
            </Link>
          </EmptyState>
        )}
      </div>

      {showPagination ? (
        <Pagination className="mt-10">
          <PaginationContent>
            {pagination.page > 1 ? (
              <PaginationItem>
                <PaginationPrevious asChild>
                  <Link href={buildPageHref(basePath, pagination.page - 1)}>
                    Anterior
                  </Link>
                </PaginationPrevious>
              </PaginationItem>
            ) : null}

            {paginationWindow(pagination.page, pagination.totalPages).map(
              (item, index) =>
                item === "ellipsis" ? (
                  <PaginationItem key={`ellipsis-${index}`}>
                    <PaginationEllipsis />
                  </PaginationItem>
                ) : (
                  <PaginationItem key={item}>
                    <PaginationLink
                      asChild
                      isActive={item === pagination.page}
                      aria-label={`Página ${item}`}
                    >
                      <Link href={buildPageHref(basePath, item)}>{item}</Link>
                    </PaginationLink>
                  </PaginationItem>
                ),
            )}

            {pagination.page < pagination.totalPages ? (
              <PaginationItem>
                <PaginationNext asChild>
                  <Link href={buildPageHref(basePath, pagination.page + 1)}>
                    Siguiente
                  </Link>
                </PaginationNext>
              </PaginationItem>
            ) : null}
          </PaginationContent>
        </Pagination>
      ) : null}

      <p className="mt-6 text-center text-caption text-muted-foreground">
        {outOfRange
          ? "La página solicitada no existe en este listado."
          : pagination.total > 0
            ? `Mostrando ${articles.length} de ${pagination.total} ${
                pagination.total === 1 ? "artículo" : "artículos"
              }`
            : "Sin artículos publicados."}
      </p>
    </>
  );
}
