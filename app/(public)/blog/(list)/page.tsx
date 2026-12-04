import type { Metadata } from "next";
import Link from "next/link";

import { Container } from "@/components/layout/container";
import { breadcrumbList } from "@/features/calculators/jsonld";
import { ArticleIndexView } from "@/features/articles/components/article-index";
import { AdSlotPlaceholder } from "@/features/public/components/ad-slot-placeholder";
import { JsonLd } from "@/features/public/components/json-ld";
import { PageBreadcrumbs } from "@/features/public/components/page-breadcrumbs";
import { buildPageMetadata } from "@/features/public/metadata";
import { siteConfig } from "@/lib/site";
import { getArticleIndex, parsePageNumber } from "@/services/public/content.service";

type BlogPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const BLOG_TITLE = "Blog: guías y explicaciones para tus cálculos";
const BLOG_DESCRIPTION =
  "Artículos y guías prácticas de CalculaCO para interpretar liquidaciones, prestaciones, impuestos y finanzas personales en Colombia.";

/**
 * Listado paginado por `searchParams` (`?page=N`).
 *
 * Convención SEO (ver `features/articles/pagination.ts`):
 * - Página 1 canónica en `/blog`, indexable.
 * - Páginas > 1 con canonical propio e indexables.
 * - Página fuera de rango: estado vacío con `noindex` (no un 404 falso).
 */
export async function generateMetadata({
  searchParams,
}: BlogPageProps): Promise<Metadata> {
  const params = await searchParams;
  const requested = parsePageNumber(params.page);
  const { pagination } = await getArticleIndex({ page: params.page });
  const outOfRange = requested > pagination.totalPages;
  const page = outOfRange ? requested : pagination.page;

  return buildPageMetadata({
    title: page > 1 ? `Blog · Página ${page}` : BLOG_TITLE,
    description: BLOG_DESCRIPTION,
    path: page > 1 ? `/blog?page=${page}` : "/blog",
    noindex: outOfRange,
  });
}

export default async function BlogPage({ searchParams }: BlogPageProps) {
  const params = await searchParams;
  const requested = parsePageNumber(params.page);
  const { articles, pagination } = await getArticleIndex({ page: params.page });
  const outOfRange = requested > pagination.totalPages;

  const breadcrumbs = [
    { name: "Inicio", url: siteConfig.url },
    { name: "Blog", url: `${siteConfig.url}/blog` },
  ];

  return (
    <>
      <JsonLd nodes={[breadcrumbList(breadcrumbs)]} />

      <Container className="py-10 sm:py-14">
        <PageBreadcrumbs items={[{ name: "Inicio", href: "/" }, { name: "Blog" }]} />

        <div className="mt-6">
          <ArticleIndexView
            title="Blog"
            eyebrow="Contenido editorial"
            description={BLOG_DESCRIPTION}
            articles={articles}
            pagination={pagination}
            basePath="/blog"
            outOfRange={outOfRange}
            emptyTitle={
              outOfRange
                ? "Esta página del blog no existe"
                : "Todavía no hay artículos publicados"
            }
            emptyDescription={
              outOfRange
                ? `El blog tiene ${pagination.totalPages} ${
                    pagination.totalPages === 1 ? "página" : "páginas"
                  } de contenido disponible.`
                : "Estamos preparando guías y explicaciones para acompañar las calculadoras. Mientras tanto, puedes explorar el catálogo de herramientas."
            }
          />
        </div>

        <div className="mt-10">
          <AdSlotPlaceholder position="after-intro" format="banner" />
        </div>

        <nav
          aria-label="Otras secciones de contenido"
          className="mt-10 flex flex-wrap gap-x-6 gap-y-2 border-t border-border pt-6"
        >
          <Link
            href="/guias"
            className="inline-flex min-h-11 items-center text-small font-medium text-primary underline-offset-4 hover:underline"
          >
            Guías prácticas
          </Link>
          <Link
            href="/calculadoras"
            className="inline-flex min-h-11 items-center text-small font-medium text-primary underline-offset-4 hover:underline"
          >
            Calculadoras
          </Link>
          <Link
            href="/buscar"
            className="inline-flex min-h-11 items-center text-small font-medium text-primary underline-offset-4 hover:underline"
          >
            Buscar en el sitio
          </Link>
        </nav>
      </Container>
    </>
  );
}
