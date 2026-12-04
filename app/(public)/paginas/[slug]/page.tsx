import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarClock, Mail } from "lucide-react";

import { Container } from "@/components/layout/container";
import { breadcrumbList } from "@/features/calculators/jsonld";
import { webPageNode } from "@/features/articles/jsonld";
import { ContentHtml } from "@/features/public/components/content-html";
import { JsonLd } from "@/features/public/components/json-ld";
import { PageBreadcrumbs } from "@/features/public/components/page-breadcrumbs";
import { formatCivilDate } from "@/lib/format";
import {
  excerptFromHtml,
  sanitizeContentHtml,
  withHeadingAnchors,
} from "@/lib/sanitize";
import { siteConfig } from "@/lib/site";
import {
  absoluteUrl,
  getPublicPage,
  listPageSlugs,
} from "@/services/public/content.service";

export const revalidate = 3600;

type InstitutionalPageProps = { params: Promise<{ slug: string }> };

export async function generateStaticParams() {
  const slugs = await listPageSlugs();
  return slugs.map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: InstitutionalPageProps): Promise<Metadata> {
  const { slug } = await params;
  const page = await getPublicPage(slug);

  if (!page) {
    return {
      title: "Página no encontrada",
      robots: { index: false, follow: false },
    };
  }

  const url = absoluteUrl(`/paginas/${page.slug}`);
  const title = page.seoTitle ?? page.title;
  const description =
    page.seoDescription ?? excerptFromHtml(page.contentHtml, 160);

  return {
    // Si el CMS define un título SEO completo, no se le añade la plantilla.
    title: page.seoTitle ? { absolute: page.seoTitle } : page.title,
    description,
    alternates: { canonical: url },
    ...(page.noindex
      ? { robots: { index: false, follow: false } }
      : {}),
    openGraph: {
      type: "website",
      locale: "es_CO",
      siteName: siteConfig.name,
      url,
      title,
      description,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
  };
}

/**
 * Páginas institucionales y legales administrables desde el CMS.
 *
 * - Sanitiza el HTML al renderizar (el contenido puede venir de un editor).
 * - `noindex` solo si la página lo indica en base de datos.
 * - 404 real cuando el slug no existe, está en borrador o archivado.
 */
export default async function InstitutionalPage({
  params,
}: InstitutionalPageProps) {
  const { slug } = await params;
  const page = await getPublicPage(slug);

  if (!page) notFound();

  const html = withHeadingAnchors(sanitizeContentHtml(page.contentHtml));
  const url = absoluteUrl(`/paginas/${page.slug}`);
  const description =
    page.seoDescription ?? excerptFromHtml(page.contentHtml, 160);
  const updatedAt = page.updatedAt.toISOString().slice(0, 10);

  const breadcrumbs = [
    { name: "Inicio", url: siteConfig.url },
    { name: page.title, url },
  ];

  return (
    <>
      <JsonLd
        nodes={[
          breadcrumbList(breadcrumbs),
          webPageNode({
            name: page.title,
            description,
            url,
            dateModified: page.updatedAt.toISOString(),
          }),
        ]}
      />

      <Container size="narrow" className="py-10 sm:py-14">
        <PageBreadcrumbs
          items={[
            { name: "Inicio", href: "/" },
            { name: page.title },
          ]}
        />

        <article className="mt-6">
          <h1 className="text-h1 text-balance font-bold tracking-tight text-foreground">
            {page.title}
          </h1>

          <p className="mt-3 inline-flex items-center gap-1.5 text-small text-muted-foreground">
            <CalendarClock aria-hidden="true" className="size-4" />
            Última actualización:{" "}
            <time dateTime={updatedAt}>{formatCivilDate(updatedAt)}</time>
          </p>

          <div className="mt-8">
            <ContentHtml html={html} />
          </div>
        </article>

        <footer className="mt-10 border-t border-border pt-6">
          <p className="flex flex-wrap items-center gap-2 text-small text-muted-foreground">
            <Mail aria-hidden="true" className="size-4" />
            ¿Detectaste un error o quieres solicitar una corrección?
            <Link
              href="/contacto"
              className="inline-flex min-h-11 items-center font-medium text-primary underline-offset-4 hover:underline"
            >
              Escríbenos
            </Link>
          </p>
          <nav aria-label="Páginas institucionales" className="mt-4">
            <ul className="flex flex-wrap gap-x-6 gap-y-1">
              <li>
                <Link
                  href="/paginas/metodologia-de-calculo"
                  className="inline-flex min-h-11 items-center text-small text-primary underline-offset-4 hover:underline"
                >
                  Metodología de cálculo
                </Link>
              </li>
              <li>
                <Link
                  href="/paginas/politica-editorial"
                  className="inline-flex min-h-11 items-center text-small text-primary underline-offset-4 hover:underline"
                >
                  Política editorial
                </Link>
              </li>
              <li>
                <Link
                  href="/paginas/transparencia-ia"
                  className="inline-flex min-h-11 items-center text-small text-primary underline-offset-4 hover:underline"
                >
                  Transparencia sobre IA
                </Link>
              </li>
              <li>
                <Link
                  href="/paginas/privacidad"
                  className="inline-flex min-h-11 items-center text-small text-primary underline-offset-4 hover:underline"
                >
                  Privacidad
                </Link>
              </li>
            </ul>
          </nav>
        </footer>
      </Container>
    </>
  );
}
