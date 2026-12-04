import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, Compass } from "lucide-react";

import { Container } from "@/components/layout/container";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { breadcrumbList } from "@/features/calculators/jsonld";
import { webPageNode } from "@/features/articles/jsonld";
import { ContentHtml } from "@/features/public/components/content-html";
import { JsonLd } from "@/features/public/components/json-ld";
import { PageBreadcrumbs } from "@/features/public/components/page-breadcrumbs";
import {
  excerptFromHtml,
  sanitizeContentHtml,
  withHeadingAnchors,
} from "@/lib/sanitize";
import { siteConfig } from "@/lib/site";
import { cn } from "@/lib/utils";
import { absoluteUrl, getPublicPage, getSiteStats } from "@/services/public/content.service";

export const revalidate = 3600;

const PAGE_SLUG = "sobre-nosotros";

/**
 * `/sobre-nosotros` es una ruta estable (enlaces externos e internos) que
 * reutiliza el contenido de la página administrable `/paginas/sobre-nosotros`.
 * La fuente de verdad (y el canonical) es la página del CMS para no duplicar el
 * documento: aquí se agrega solo navegación institucional y cifras reales del
 * sitio calculadas en el servidor.
 */
export async function generateMetadata(): Promise<Metadata> {
  const page = await getPublicPage(PAGE_SLUG);
  const title = page?.seoTitle ?? "Sobre CalculaCO";
  const description =
    page?.seoDescription ??
    "CalculaCO es una plataforma de calculadoras gratuitas para Colombia: laborales, financieras, tributarias y de utilidad.";
  const canonical = absoluteUrl(`/paginas/${PAGE_SLUG}`);

  return {
    title: page?.seoTitle ? { absolute: page.seoTitle } : title,
    description,
    alternates: { canonical },
    openGraph: {
      type: "website",
      locale: "es_CO",
      siteName: siteConfig.name,
      url: canonical,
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

const institutionalLinks = [
  {
    href: "/paginas/metodologia-de-calculo",
    label: "Metodología de cálculo",
    description: "Cómo se resuelven los parámetros legales y el redondeo.",
  },
  {
    href: "/paginas/politica-editorial",
    label: "Política editorial",
    description: "Investigación, revisión humana y uso de inteligencia artificial.",
  },
  {
    href: "/paginas/transparencia-ia",
    label: "Transparencia sobre IA",
    description: "Qué hace y qué no hace la IA en CalculaCO.",
  },
  {
    href: "/paginas/correcciones",
    label: "Política de correcciones",
    description: "Cómo reportar y corregir errores de contenido o de cálculo.",
  },
];

export default async function AboutPage() {
  const [page, stats] = await Promise.all([
    getPublicPage(PAGE_SLUG),
    getSiteStats(),
  ]);

  if (!page) notFound();

  const html = withHeadingAnchors(sanitizeContentHtml(page.contentHtml));
  const canonical = absoluteUrl(`/paginas/${PAGE_SLUG}`);

  return (
    <>
      <JsonLd
        nodes={[
          breadcrumbList([
            { name: "Inicio", url: siteConfig.url },
            { name: "Sobre nosotros", url: absoluteUrl("/sobre-nosotros") },
          ]),
          webPageNode({
            name: page.title,
            description:
              page.seoDescription ?? excerptFromHtml(page.contentHtml, 160),
            url: canonical,
            dateModified: page.updatedAt.toISOString(),
          }),
        ]}
      />

      <Container size="narrow" className="py-10 sm:py-14">
        <PageBreadcrumbs
          items={[{ name: "Inicio", href: "/" }, { name: "Sobre nosotros" }]}
        />

        <article className="mt-6">
          <Badge variant="info">Proyecto editorial independiente</Badge>
          <h1 className="mt-3 text-h1 text-balance font-bold tracking-tight text-foreground">
            {page.title}
          </h1>

          <div className="mt-8">
            <ContentHtml html={html} />
          </div>
        </article>

        <section
          aria-labelledby="calculaco-en-cifras"
          className="mt-10 rounded-xl border border-border bg-card p-6"
        >
          <h2
            id="calculaco-en-cifras"
            className="text-h3 font-semibold text-foreground"
          >
            CalculaCO en cifras
          </h2>
          <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
            {[
              { label: "Calculadoras publicadas", value: stats.calculators },
              { label: "Categorías", value: stats.categories },
              { label: "Artículos publicados", value: stats.articles },
              { label: "Páginas institucionales", value: stats.pages },
            ].map((item) => (
              <div key={item.label}>
                <dt className="text-caption text-muted-foreground">
                  {item.label}
                </dt>
                <dd className="text-h2 font-semibold tabular-nums text-foreground">
                  {item.value}
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-caption text-muted-foreground">
            Cifras calculadas desde la base de datos del sitio en el momento de
            publicar esta página.
          </p>
        </section>

        <section aria-labelledby="paginas-institucionales" className="mt-10">
          <h2
            id="paginas-institucionales"
            className="text-h2 font-semibold text-foreground"
          >
            Cómo trabajamos
          </h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {institutionalLinks.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className="group flex h-full flex-col rounded-xl border border-border bg-card p-4 hover:border-primary/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                >
                  <span className="flex items-center gap-1.5 text-small font-semibold text-foreground">
                    {link.label}
                    <ArrowRight
                      aria-hidden="true"
                      className="size-4 text-primary transition-transform group-hover:translate-x-0.5"
                    />
                  </span>
                  <span className="mt-1 text-small text-muted-foreground">
                    {link.description}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <div className="mt-10 flex flex-wrap gap-3">
          <Link
            href="/calculadoras"
            className={cn(buttonVariants({ size: "lg" }))}
          >
            <Compass aria-hidden="true" />
            Explorar calculadoras
          </Link>
          <Link
            href="/contacto"
            className={cn(buttonVariants({ variant: "outline", size: "lg" }))}
          >
            Escríbenos
          </Link>
        </div>
      </Container>
    </>
  );
}
