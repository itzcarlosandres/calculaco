import type { Metadata } from "next";
import Link from "next/link";

import { Container } from "@/components/layout/container";
import { Button } from "@/components/ui/button";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { CalculatorGrid } from "@/features/calculators/components/calculator-card";
import { CalculatorIcon } from "@/features/calculators/icon-map";
import { breadcrumbList, jsonLdGraph } from "@/features/calculators/jsonld";
import { siteConfig } from "@/lib/site";
import {
  listCategories,
  listPublishedCalculators,
} from "@/services/calculators.service";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Calculadoras gratuitas para Colombia",
  description:
    "Todas las calculadoras de CalculaCO: laborales, financieras, tributarias y herramientas de utilidad con parámetros legales verificados.",
  alternates: { canonical: `${siteConfig.url}/calculadoras` },
  openGraph: {
    title: "Calculadoras gratuitas para Colombia · CalculaCO",
    description:
      "Explora el catálogo completo de calculadoras gratuitas para Colombia.",
    url: `${siteConfig.url}/calculadoras`,
    type: "website",
  },
};

export default async function CalculatorsIndexPage() {
  const [calculators, categories] = await Promise.all([
    listPublishedCalculators(),
    listCategories(),
  ]);

  const breadcrumbs = [
    { name: "Inicio", url: siteConfig.url },
    { name: "Calculadoras", url: `${siteConfig.url}/calculadoras` },
  ];

  return (
    <>
      <script
        type="application/ld+json"
        // JSON-LD generado por nosotros a partir de datos del propio sitio.
        dangerouslySetInnerHTML={{ __html: jsonLdGraph([breadcrumbList(breadcrumbs)]) }}
      />

      <Container className="py-10 sm:py-14">
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink href="/">Inicio</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage>Calculadoras</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>

        <h1 className="mt-4 text-h1 font-bold tracking-tight text-foreground">
          Calculadoras gratuitas para Colombia
        </h1>
        <p className="mt-3 max-w-2xl text-body text-muted-foreground">
          Herramientas para calcular salario, prestaciones sociales, impuestos,
          créditos y utilidades. Cada calculadora usa fórmulas documentadas y
          parámetros legales con vigencia verificada.
        </p>

        <nav aria-label="Categorías" className="mt-8">
          <ul className="flex flex-wrap gap-2">
            {categories.map((category) => (
              <li key={category.slug}>
                <Button asChild variant="outline" size="sm">
                  <Link href={`/calculadoras/${category.slug}`}>
                    <CalculatorIcon name={category.icon} className="size-4" />
                    {category.name}
                  </Link>
                </Button>
              </li>
            ))}
          </ul>
        </nav>

        {categories.map((category) => {
          const items = calculators.filter(
            (calculator) => calculator.category.slug === category.slug,
          );
          if (items.length === 0) return null;

          return (
            <section
              key={category.slug}
              aria-labelledby={`categoria-${category.slug}`}
              className="mt-12"
            >
              <div className="flex flex-wrap items-end justify-between gap-2">
                <h2
                  id={`categoria-${category.slug}`}
                  className="text-h2 font-semibold text-foreground"
                >
                  {category.name}
                </h2>
                <Link
                  href={`/calculadoras/${category.slug}`}
                  className="text-small text-primary underline-offset-4 hover:underline"
                >
                  Ver categoría
                </Link>
              </div>
              {category.description && (
                <p className="mt-1 max-w-2xl text-body text-muted-foreground">
                  {category.description}
                </p>
              )}
              <div className="mt-5">
                <CalculatorGrid calculators={items} />
              </div>
            </section>
          );
        })}

        {calculators.length === 0 && (
          <p className="mt-10 rounded-xl border border-border bg-card p-6 text-body text-muted-foreground">
            El catálogo está en preparación. Vuelve pronto para encontrar las
            calculadoras publicadas.
          </p>
        )}
      </Container>
    </>
  );
}
