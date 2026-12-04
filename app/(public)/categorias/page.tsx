import type { Metadata } from "next";
import Link from "next/link";

import { Container } from "@/components/layout/container";
import { breadcrumbList } from "@/features/calculators/jsonld";
import { CalculatorIcon } from "@/features/calculators/icon-map";
import { webPageNode } from "@/features/articles/jsonld";
import { EmptyState } from "@/features/public/components/empty-state";
import { JsonLd } from "@/features/public/components/json-ld";
import { PageBreadcrumbs } from "@/features/public/components/page-breadcrumbs";
import { buildPageMetadata } from "@/features/public/metadata";
import { siteConfig } from "@/lib/site";
import {
  listCategories,
  listPublishedCalculators,
} from "@/services/calculators.service";
import { absoluteUrl } from "@/services/public/content.service";

export const revalidate = 3600;

const TITLE = "Categorías de calculadoras";
const DESCRIPTION =
  "Las cuatro categorías de herramientas de CalculaCO: laboral, financiera, tributaria y utilidades. Elige un área para ver sus calculadoras publicadas.";

export const metadata: Metadata = buildPageMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/categorias",
});

/**
 * Índice de categorías de calculadoras. Reutiliza `services/calculators.service`
 * (no duplica el catálogo) y enlaza a las páginas canónicas
 * `/calculadoras/[categoria]`. La ruta `/categorias/[slug]` redirige con 301 a
 * esa misma página para no crear contenido duplicado.
 */
export default async function CategoriesPage() {
  const [categories, calculators] = await Promise.all([
    listCategories(),
    listPublishedCalculators(),
  ]);

  const publishedByCategory = new Map<string, number>();
  for (const calculator of calculators) {
    const slug = calculator.category.slug;
    publishedByCategory.set(slug, (publishedByCategory.get(slug) ?? 0) + 1);
  }

  return (
    <>
      <JsonLd
        nodes={[
          breadcrumbList([
            { name: "Inicio", url: siteConfig.url },
            { name: "Categorías", url: absoluteUrl("/categorias") },
          ]),
          webPageNode({
            name: TITLE,
            description: DESCRIPTION,
            url: absoluteUrl("/categorias"),
          }),
        ]}
      />

      <Container className="py-10 sm:py-14">
        <PageBreadcrumbs
          items={[{ name: "Inicio", href: "/" }, { name: "Categorías" }]}
        />

        <header className="mt-6 max-w-3xl">
          <h1 className="text-h1 text-balance font-bold tracking-tight text-foreground">
            Categorías de calculadoras
          </h1>
          <p className="mt-3 text-body text-pretty text-muted-foreground">
            {DESCRIPTION}
          </p>
        </header>

        {categories.length > 0 ? (
          <ul className="mt-8 grid gap-4 sm:grid-cols-2">
            {categories.map((category) => {
              const count = publishedByCategory.get(category.slug) ?? 0;
              return (
                <li key={category.slug} className="h-full">
                  <Link
                    href={`/calculadoras/${category.slug}`}
                    className="group flex h-full flex-col rounded-xl border border-border bg-card p-5 shadow-soft transition-colors hover:border-primary/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                  >
                    <span className="flex size-11 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <CalculatorIcon name={category.icon} className="size-5" />
                    </span>
                    <h2 className="mt-4 text-h3 font-semibold text-foreground">
                      {category.name}
                    </h2>
                    {category.description ? (
                      <p className="mt-2 text-small leading-relaxed text-muted-foreground">
                        {category.description}
                      </p>
                    ) : null}
                    <span className="mt-auto pt-4 text-caption text-muted-foreground">
                      {count === 1
                        ? "1 calculadora publicada"
                        : `${count} calculadoras publicadas`}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="mt-8">
            <EmptyState
              title="Categorías en preparación"
              description="Todavía no hay categorías de calculadoras activas. Vuelve pronto para encontrar las herramientas publicadas."
            />
          </div>
        )}

        <p className="mt-8 text-small text-muted-foreground">
          ¿Buscas una herramienta concreta?{" "}
          <Link href="/buscar" className="link">
            Usa el buscador
          </Link>{" "}
          o revisa el{" "}
          <Link href="/calculadoras" className="link">
            catálogo completo
          </Link>
          .
        </p>
      </Container>
    </>
  );
}
