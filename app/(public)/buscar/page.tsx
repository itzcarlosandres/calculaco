import type { Metadata } from "next";
import Link from "next/link";
import { SearchX, SlidersHorizontal } from "lucide-react";

import { Container } from "@/components/layout/container";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { CalculatorGrid } from "@/features/calculators/components/calculator-card";
import { CalculatorIcon } from "@/features/calculators/icon-map";
import { ArticleCard } from "@/features/articles/components/article-card";
import { EmptyState } from "@/features/public/components/empty-state";
import { buildPageMetadata } from "@/features/public/metadata";
import { PageBreadcrumbs } from "@/features/public/components/page-breadcrumbs";
import { PopularSearches } from "@/features/search/components/popular-searches";
import { SearchForm } from "@/features/search/components/search-form";
import { SearchTracker } from "@/features/search/components/search-tracker";
import { cn } from "@/lib/utils";
import {
  MIN_QUERY_LENGTH,
  SEARCH_FILTERS,
  cleanSearchQuery,
  getSearchSuggestions,
  parseSearchFilter,
  searchSite,
  type SearchFilter,
} from "@/services/public/search.service";

type SearchPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const SEARCH_TITLE = "Buscar calculadoras, guías y artículos";
const SEARCH_DESCRIPTION =
  "Busca en el catálogo de CalculaCO: calculadoras laborales, financieras, tributarias y de utilidad, además de guías y artículos.";

function searchHref(query: string, filter: SearchFilter): string {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (filter !== "todo") params.set("tipo", filter);
  const qs = params.toString();
  return qs ? `/buscar?${qs}` : "/buscar";
}

export async function generateMetadata({
  searchParams,
}: SearchPageProps): Promise<Metadata> {
  const params = await searchParams;
  const query = cleanSearchQuery(params.q);
  const filter = parseSearchFilter(params.tipo);

  return buildPageMetadata({
    title: query ? `Resultados para «${query}»` : SEARCH_TITLE,
    description: SEARCH_DESCRIPTION,
    path: searchHref(query, filter),
    // La página de resultados nunca se indexa (contenido de consulta efímero).
    noindex: true,
  });
}

/**
 * Buscador real sobre Prisma (`contains` insensible a mayúsculas).
 *
 * - `noindex` siempre en la página de resultados.
 * - Filtros por tipo con enlaces normales (funcionan sin JavaScript).
 * - Registro en `SearchLog` mediante Server Action con rate limit, sin datos
 *   personales. La búsqueda funciona aunque JavaScript esté desactivado; en ese
 *   caso simplemente no se registra la métrica.
 */
export default async function SearchPage({ searchParams }: SearchPageProps) {
  const params = await searchParams;
  const [results, suggestions] = await Promise.all([
    searchSite({ q: params.q, tipo: params.tipo }),
    getSearchSuggestions(),
  ]);

  const { query, filter, calculators, articles, pages, totals, executed } = results;
  const hasResults = calculators.length + articles.length > 0;

  const suggestionTerms = [
    ...suggestions.popular.slice(0, 6),
    ...suggestions.categories.map((category) => category.name),
  ];

  const filterEntries = Object.entries(SEARCH_FILTERS) as Array<
    [SearchFilter, string]
  >;

  return (
    <>
      <Container className="py-10 sm:py-14">
        <PageBreadcrumbs
          items={[{ name: "Inicio", href: "/" }, { name: "Buscar" }]}
        />

        <header className="mt-6 max-w-3xl">
          <h1 className="text-h1 text-balance font-bold tracking-tight text-foreground">
            {executed ? "Resultados de búsqueda" : "Buscar en CalculaCO"}
          </h1>
          <p className="mt-3 text-body text-pretty text-muted-foreground">
            Busca por nombre de calculadora, tema o palabra clave. Por ejemplo:
            liquidación, IVA, cesantías o préstamos.
          </p>

          <div className="mt-6">
            <SearchForm
              id="search-page"
              defaultValue={query}
              suggestions={suggestionTerms}
            />
          </div>
        </header>

        {executed ? (
          <>
            <SearchTracker query={query} resultsCount={totals.total} />

            <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
              <p aria-live="polite" className="text-small text-muted-foreground">
                {hasResults
                  ? `${totals.total} ${
                      totals.total === 1 ? "resultado" : "resultados"
                    } para «${query}»`
                  : `Sin resultados para «${query}»`}
              </p>
              <p className="inline-flex items-center gap-1.5 text-caption text-muted-foreground">
                <SlidersHorizontal aria-hidden="true" className="size-4" />
                Filtra por tipo de contenido
              </p>
            </div>

            <nav aria-label="Filtrar resultados por tipo" className="mt-4">
              <ul className="flex flex-wrap gap-2">
                {filterEntries.map(([key, label]) => {
                  const active = filter === key;
                  return (
                    <li key={key}>
                      <Link
                        href={searchHref(query, key)}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          buttonVariants({
                            variant: active ? "default" : "outline",
                            size: "sm",
                          }),
                          "min-h-11",
                        )}
                      >
                        {label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>

            {hasResults ? (
              <div className="mt-8 space-y-12">
                {calculators.length > 0 ? (
                  <section aria-labelledby="resultados-calculadoras">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h2
                        id="resultados-calculadoras"
                        className="text-h2 font-semibold text-foreground"
                      >
                        Calculadoras
                      </h2>
                      <span className="text-small text-muted-foreground">
                        {totals.calculators}{" "}
                        {totals.calculators === 1 ? "coincidencia" : "coincidencias"}
                      </span>
                    </div>
                    <div className="mt-5">
                      <CalculatorGrid calculators={calculators} />
                    </div>
                  </section>
                ) : null}

                {articles.length > 0 ? (
                  <section aria-labelledby="resultados-articulos">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h2
                        id="resultados-articulos"
                        className="text-h2 font-semibold text-foreground"
                      >
                        Artículos y guías
                      </h2>
                      <span className="text-small text-muted-foreground">
                        {totals.articles}{" "}
                        {totals.articles === 1 ? "coincidencia" : "coincidencias"}
                      </span>
                    </div>
                    <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                      {articles.map((article) => (
                        <li key={article.slug} className="h-full">
                          <ArticleCard article={article} />
                        </li>
                      ))}
                    </ul>
                  </section>
                ) : null}
                {pages.length > 0 ? (
                  <section aria-labelledby="resultados-paginas">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h2
                        id="resultados-paginas"
                        className="text-h2 font-semibold text-foreground"
                      >
                        Páginas y recursos
                      </h2>
                      <span className="text-small text-muted-foreground">
                        {totals.pages}{" "}
                        {totals.pages === 1 ? "coincidencia" : "coincidencias"}
                      </span>
                    </div>
                    <ul className="mt-5 grid gap-3 sm:grid-cols-2">
                      {pages.map((result) => (
                        <li key={result.id}>
                          <Link
                            href={result.href}
                            className="group flex h-full flex-col gap-1 rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/30 hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none"
                          >
                            <span className="text-body font-semibold text-foreground group-hover:text-primary">
                              {result.title}
                            </span>
                            {result.description && (
                              <span className="text-small text-muted-foreground">
                                {result.description}
                              </span>
                            )}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </section>
                ) : null}
              </div>
            ) : (
              <div className="mt-8">
                <EmptyState
                  title={`No encontramos resultados para «${query}»`}
                  description={
                    query.length < MIN_QUERY_LENGTH
                      ? "Escribe al menos dos caracteres para buscar."
                      : "Revisa la ortografía, prueba con una palabra más general o consulta las calculadoras destacadas. También puedes sugerir una herramienta desde la página de contacto."
                  }
                >
                  <Link
                    href="/calculadoras"
                    className={cn(buttonVariants({ size: "default" }))}
                  >
                    Ver todas las calculadoras
                  </Link>
                  <Link
                    href="/contacto"
                    className={cn(
                      buttonVariants({ variant: "outline", size: "default" }),
                    )}
                  >
                    Sugerir una herramienta
                  </Link>
                </EmptyState>

                <div className="mt-8 space-y-8">
                  <PopularSearches
                    terms={suggestions.popular}
                    label="Prueba con una calculadora popular"
                  />

                  <section aria-labelledby="categorias-sugeridas">
                    <h2
                      id="categorias-sugeridas"
                      className="text-h4 font-semibold text-foreground"
                    >
                      Explora por categoría
                    </h2>
                    <ul className="mt-3 flex flex-wrap gap-2">
                      {suggestions.categories.map((category) => (
                        <li key={category.slug}>
                          <Badge asChild variant="outline">
                            <Link
                              href={`/calculadoras/${category.slug}`}
                              className="min-h-11 gap-1.5 px-3 py-2 text-small font-normal"
                            >
                              <CalculatorIcon
                                name={category.icon}
                                className="size-4"
                              />
                              {category.name}
                            </Link>
                          </Badge>
                        </li>
                      ))}
                    </ul>
                  </section>
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="mt-10 space-y-12">
            <PopularSearches
              terms={suggestions.popular}
              label="Búsquedas populares"
            />

            <p className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-4 py-3 text-small text-muted-foreground">
              <SearchX aria-hidden="true" className="size-4 shrink-0" />
              {query.length > 0 && query.length < MIN_QUERY_LENGTH
                ? "La búsqueda necesita al menos dos caracteres."
                : "Escribe una palabra clave para buscar en el catálogo."}
            </p>

            <section aria-labelledby="buscador-destacadas">
              <h2
                id="buscador-destacadas"
                className="text-h2 font-semibold text-foreground"
              >
                Calculadoras destacadas
              </h2>
              <div className="mt-5">
                <CalculatorGrid calculators={suggestions.calculators} />
              </div>
            </section>

            <section aria-labelledby="buscador-categorias">
              <h2
                id="buscador-categorias"
                className="text-h2 font-semibold text-foreground"
              >
                Categorías
              </h2>
              <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {suggestions.categories.map((category) => (
                  <li key={category.slug}>
                    <Link
                      href={`/calculadoras/${category.slug}`}
                      className="flex h-full items-center gap-3 rounded-xl border border-border bg-card p-4 text-small font-medium text-foreground hover:border-primary/40"
                    >
                      <span className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                        <CalculatorIcon
                          name={category.icon}
                          className="size-4"
                        />
                      </span>
                      {category.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>

            {suggestions.latestArticles.length > 0 ? (
              <section aria-labelledby="buscador-articulos">
                <h2
                  id="buscador-articulos"
                  className="text-h2 font-semibold text-foreground"
                >
                  Artículos recientes
                </h2>
                <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {suggestions.latestArticles.map((article) => (
                    <li key={article.slug} className="h-full">
                      <ArticleCard article={article} />
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </div>
        )}
      </Container>
    </>
  );
}
