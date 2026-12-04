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

type GuidesPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const GUIDES_TITLE = "Guías prácticas para tus cálculos";
const GUIDES_DESCRIPTION =
  "Guías editoriales de CalculaCO: explicaciones paso a paso sobre liquidaciones, prestaciones, impuestos y finanzas personales en Colombia.";

/**
 * Guías: mismo motor de listado que `/blog`, restringido al criterio editorial
 * de guía (categoría `guia*` o etiqueta de guía). Misma convención de
 * paginación indexable y `noindex` solo en páginas fuera de rango.
 */
export async function generateMetadata({
  searchParams,
}: GuidesPageProps): Promise<Metadata> {
  const params = await searchParams;
  const requested = parsePageNumber(params.page);
  const { pagination } = await getArticleIndex({
    page: params.page,
    guideOnly: true,
  });
  const outOfRange = requested > pagination.totalPages;
  const page = outOfRange ? requested : pagination.page;

  return buildPageMetadata({
    title: page > 1 ? `Guías · Página ${page}` : GUIDES_TITLE,
    description: GUIDES_DESCRIPTION,
    path: page > 1 ? `/guias?page=${page}` : "/guias",
    noindex: outOfRange,
  });
}

export default async function GuidesPage({ searchParams }: GuidesPageProps) {
  const params = await searchParams;
  const requested = parsePageNumber(params.page);
  const { articles, pagination } = await getArticleIndex({
    page: params.page,
    guideOnly: true,
  });
  const outOfRange = requested > pagination.totalPages;

  const breadcrumbs = [
    { name: "Inicio", url: siteConfig.url },
    { name: "Guías", url: `${siteConfig.url}/guias` },
  ];

  return (
    <>
      <JsonLd nodes={[breadcrumbList(breadcrumbs)]} />

      <Container className="py-10 sm:py-14">
        <PageBreadcrumbs
          items={[{ name: "Inicio", href: "/" }, { name: "Guías" }]}
        />

        <div className="mt-6">
          <ArticleIndexView
            title="Guías"
            eyebrow="Aprende a interpretar tus resultados"
            description={GUIDES_DESCRIPTION}
            articles={articles}
            pagination={pagination}
            basePath="/guias"
            outOfRange={outOfRange}
            emptyTitle={
              outOfRange
                ? "Esta página de guías no existe"
                : "Todavía no hay guías publicadas"
            }
            emptyDescription={
              outOfRange
                ? `Las guías tienen ${pagination.totalPages} ${
                    pagination.totalPages === 1 ? "página" : "páginas"
                  } de contenido disponible.`
                : "Estamos preparando guías prácticas para acompañar las calculadoras. Mientras tanto, puedes leer el blog o explorar las herramientas."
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
            href="/blog"
            className="inline-flex min-h-11 items-center text-small font-medium text-primary underline-offset-4 hover:underline"
          >
            Todo el blog
          </Link>
          <Link
            href="/calculadoras"
            className="inline-flex min-h-11 items-center text-small font-medium text-primary underline-offset-4 hover:underline"
          >
            Calculadoras
          </Link>
        </nav>
      </Container>
    </>
  );
}
