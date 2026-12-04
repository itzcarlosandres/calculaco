import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Container } from "@/components/layout/container";
import { CalculatorGrid } from "@/features/calculators/components/calculator-card";
import { breadcrumbList, jsonLdGraph } from "@/features/calculators/jsonld";
import { siteConfig } from "@/lib/site";
import {
  listCalculatorsByCategory,
  listCategories,
} from "@/services/calculators.service";

export const revalidate = 3600;

type PageParams = { params: Promise<{ categoria: string }> };

export async function generateStaticParams() {
  const categories = await listCategories();
  return categories.map((category) => ({ categoria: category.slug }));
}

export async function generateMetadata({ params }: PageParams): Promise<Metadata> {
  const { categoria } = await params;
  const categories = await listCategories();
  const category = categories.find((item) => item.slug === categoria);

  if (!category) {
    return { title: "Categoría no encontrada", robots: { index: false, follow: false } };
  }

  const title = category.seoTitle ?? `${category.name} · Calculadoras para Colombia`;
  const description =
    category.seoDescription ??
    category.description ??
    `Calculadoras de ${category.name.toLowerCase()} para Colombia.`;
  const url = `${siteConfig.url}/calculadoras/${category.slug}`;

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, type: "website" },
  };
}

export default async function CategoryPage({ params }: PageParams) {
  const { categoria } = await params;
  const [categories, calculators] = await Promise.all([
    listCategories(),
    listCalculatorsByCategory(categoria),
  ]);

  const category = categories.find((item) => item.slug === categoria);
  if (!category) notFound();

  const breadcrumbs = [
    { name: "Inicio", url: siteConfig.url },
    { name: "Calculadoras", url: `${siteConfig.url}/calculadoras` },
    { name: category.name, url: `${siteConfig.url}/calculadoras/${category.slug}` },
  ];

  return (
    <>
      <script
        type="application/ld+json"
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
              <BreadcrumbLink href="/calculadoras">Calculadoras</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage>{category.name}</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>

        <h1 className="mt-4 text-h1 font-bold tracking-tight text-foreground">
          Calculadoras de {category.name.toLowerCase()}
        </h1>
        {category.description && (
          <p className="mt-3 max-w-2xl text-body text-muted-foreground">
            {category.description}
          </p>
        )}

        <div className="mt-8">
          {calculators.length > 0 ? (
            <CalculatorGrid calculators={calculators} />
          ) : (
            <p className="rounded-xl border border-border bg-card p-6 text-body text-muted-foreground">
              Todavía no hay calculadoras publicadas en esta categoría. Estamos
              verificando los parámetros legales antes de publicarlas.
            </p>
          )}
        </div>

        <nav aria-label="Otras categorías" className="mt-12 border-t border-border pt-6">
          <h2 className="text-h3 font-semibold text-foreground">Otras categorías</h2>
          <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
            {categories
              .filter((item) => item.slug !== category.slug)
              .map((item) => (
                <li key={item.slug}>
                  <Link
                    href={`/calculadoras/${item.slug}`}
                    className="text-body text-primary underline-offset-4 hover:underline"
                  >
                    {item.name}
                  </Link>
                </li>
              ))}
          </ul>
        </nav>
      </Container>
    </>
  );
}
