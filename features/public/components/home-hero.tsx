import Link from "next/link";
import { ArrowRight, ShieldCheck } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { SearchForm } from "@/features/search/components/search-form";
import { PopularSearches } from "@/features/search/components/popular-searches";

/**
 * Hero de la portada: título y descripción fijados por el encargo del sitio,
 * buscador GET y sugerencias basadas en calculadoras reales publicadas.
 */
export function HomeHero({
  popularTerms,
  totalCalculators,
  totalCategories,
}: {
  popularTerms: string[];
  totalCalculators: number;
  totalCategories: number;
}) {
  return (
    <section
      aria-labelledby="home-title"
      className="border-b border-border bg-gradient-to-b from-accent/60 to-background"
    >
      <div className="container-page py-12 sm:py-16 lg:py-20">
        <div className="mx-auto max-w-3xl text-center">
          <Badge variant="outline" className="gap-1.5">
            <ShieldCheck aria-hidden="true" className="size-4" />
            Parámetros legales con fuente y vigencia
          </Badge>

          <h1
            id="home-title"
            className="mt-5 text-h1 text-balance font-bold tracking-tight text-foreground"
          >
            Calculadoras gratuitas para Colombia
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-lead text-pretty text-muted-foreground">
            Calcula tu salario, prestaciones sociales, impuestos, créditos y mucho
            más con nuestras herramientas gratuitas.
          </p>

          <div className="mx-auto mt-8 max-w-2xl">
            <SearchForm
              id="home-search"
              suggestions={popularTerms}
              size="large"
            />
          </div>

          <PopularSearches
            terms={popularTerms}
            className="mx-auto mt-6 max-w-2xl text-left"
          />

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/calculadoras"
              className={cn(buttonVariants({ size: "lg" }))}
            >
              Ver todas las calculadoras
              <ArrowRight aria-hidden="true" />
            </Link>
            <Link
              href="/categorias"
              className={cn(buttonVariants({ variant: "outline", size: "lg" }))}
            >
              Explorar por categoría
            </Link>
          </div>

          <p className="mt-6 text-small text-muted-foreground">
            {totalCalculators > 0
              ? `${totalCalculators} calculadoras publicadas`
              : "Calculadoras en preparación"}{" "}
            ·{" "}
            {totalCategories > 0
              ? `${totalCategories} categorías`
              : "Categorías en preparación"}{" "}
            · Resultados con desglose y fuentes
          </p>
        </div>
      </div>
    </section>
  );
}
