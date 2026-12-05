import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CalendarDays, ExternalLink, ShieldAlert } from "lucide-react";

import { Container } from "@/components/layout/container";
import { Badge } from "@/components/ui/badge";
import { PageBreadcrumbs } from "@/features/public/components/page-breadcrumbs";
import { buildPageMetadata } from "@/features/public/metadata";
import { breadcrumbList, jsonLdGraph } from "@/features/calculators/jsonld";
import { getCalculatorBySlug } from "@/calculators/registry";
import { LEGAL_VALUE_PAGES } from "@/features/legal-values/parameters";
import { siteConfig } from "@/lib/site";
import {
  formatLegalValue,
  getLegalValueYear,
  listLegalValuePages,
} from "@/services/legal-values.service";

export const revalidate = 3600;

type PageProps = { params: Promise<{ slug: string; anio: string }> };

/** Rutas estáticas: cada valor documentado × cada año con versión registrada. */
export async function generateStaticParams() {
  const pages = await listLegalValuePages();
  return pages.flatMap((page) => {
    const definition = LEGAL_VALUE_PAGES.find((item) => item.slug === page.definition.slug);
    if (!definition) return [];
    return page.years.map((year) => ({
      slug: definition.slug,
      anio: String(year),
    }));
  });
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug, anio } = await params;
  const year = Number(anio);
  const result = Number.isInteger(year) ? await getLegalValueYear(slug, year) : null;

  if (!result) {
    return { title: "Valor no encontrado", robots: { index: false, follow: false } };
  }

  const { page, version } = result;
  const value = version.verified
    ? formatLegalValue(version.value, page.definition.unit)
    : "pendiente de verificación";

  return buildPageMetadata({
    title: `${page.definition.name} ${year} en Colombia: ${value}`,
    description: `${page.definition.name} en Colombia para ${year}: ${value}. Vigencia, norma que lo fija y fuente oficial verificada.`,
    path: `/valores-legales/${slug}/${anio}`,
  });
}

export default async function LegalValueYearPage({ params }: PageProps) {
  const { slug, anio } = await params;
  const year = Number(anio);
  if (!Number.isInteger(year)) notFound();

  const result = await getLegalValueYear(slug, year);
  if (!result) notFound();

  const { page, version } = result;
  const { definition } = page;
  const path = `/valores-legales/${definition.slug}/${year}`;

  const related = definition.relatedCalculatorSlugs
    .map((calculatorSlug) => {
      const calculator = getCalculatorBySlug(calculatorSlug);
      return calculator
        ? {
            name: calculator.name,
            href: `/calculadoras/${calculator.category}/${calculator.slug}`,
          }
        : null;
    })
    .filter((item): item is { name: string; href: string } => item !== null);

  const valueLabel = version.verified
    ? formatLegalValue(version.value, definition.unit)
    : "Pendiente de verificación";

  const breadcrumbs = [
    { name: "Inicio", url: siteConfig.url },
    { name: "Valores legales", url: `${siteConfig.url}/valores-legales` },
    {
      name: definition.name,
      url: `${siteConfig.url}/valores-legales/${definition.slug}`,
    },
    { name: String(year), url: `${siteConfig.url}${path}` },
  ];

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: jsonLdGraph([
            breadcrumbList(breadcrumbs),
            {
              "@type": "WebPage",
              name: `${definition.name} ${year} en Colombia`,
              description: `${definition.name} en Colombia para ${year}: ${valueLabel}`,
              url: `${siteConfig.url}${path}`,
              dateModified: page.updatedAt.toISOString().slice(0, 10),
              inLanguage: siteConfig.locale,
            },
          ]),
        }}
      />

      <Container className="py-10 sm:py-14">
        <PageBreadcrumbs
          items={[
            { name: "Inicio", href: "/" },
            { name: "Valores legales", href: "/valores-legales" },
            { name: definition.name, href: `/valores-legales/${definition.slug}` },
            { name: String(year) },
          ]}
        />

        <header className="mt-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={version.verified ? "success" : "warning"}>
              {version.verified ? "Verificado con fuente oficial" : "Pendiente de verificación"}
            </Badge>
            <span className="inline-flex items-center gap-1.5 text-small text-muted-foreground">
              <CalendarDays aria-hidden="true" className="size-4" />
              Vigencia {version.validFrom}
              {version.validTo ? ` → ${version.validTo}` : " → actualidad"}
            </span>
          </div>

          <h1 className="mt-3 text-h1 font-bold tracking-tight text-foreground">
            {definition.name} en {year}:{" "}
            <span className="tabular-nums text-primary">{valueLabel}</span>
          </h1>
          <p className="mt-3 max-w-3xl text-body text-muted-foreground">
            {definition.intro}
          </p>
        </header>

        <section
          aria-labelledby="detalle"
          className="mt-8 rounded-xl border border-border bg-card p-6 shadow-soft"
        >
          <h2 id="detalle" className="text-h3 font-semibold text-foreground">
            Detalle del dato
          </h2>
          <dl className="mt-4 grid gap-4 text-small sm:grid-cols-2">
            <div>
              <dt className="text-muted-foreground">Valor</dt>
              <dd className="text-body font-semibold tabular-nums text-foreground">
                {valueLabel}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Norma</dt>
              <dd className="text-body text-foreground">
                {version.normativeRef ?? "Pendiente de verificación"}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Fuente</dt>
              <dd className="text-body text-foreground">
                {version.sourceUrl ? (
                  <a
                    href={version.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="inline-flex items-center gap-1 text-primary underline-offset-4 hover:underline"
                  >
                    {version.sourceName ?? "Consultar fuente"}
                    <ExternalLink aria-hidden="true" className="size-3.5" />
                  </a>
                ) : (
                  (version.sourceName ?? "Pendiente de verificación")
                )}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Verificado el</dt>
              <dd className="text-body text-foreground">{version.verifiedAt ?? "—"}</dd>
            </div>
            {version.changeNote && (
              <div className="sm:col-span-2">
                <dt className="text-muted-foreground">Nota</dt>
                <dd className="text-body text-foreground">{version.changeNote}</dd>
              </div>
            )}
          </dl>
        </section>

        {related.length > 0 && (
          <section aria-labelledby="calculadoras" className="mt-10">
            <h2 id="calculadoras" className="text-h2 font-semibold text-foreground">
              Calcula con este valor
            </h2>
            <ul className="mt-4 flex flex-wrap gap-2">
              {related.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="inline-flex min-h-11 items-center rounded-full border border-border bg-card px-4 text-small font-medium text-foreground transition-colors hover:border-primary/40 hover:text-primary"
                  >
                    {item.name}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <div className="mt-10 flex flex-wrap items-center gap-4">
          <Link
            href={`/valores-legales/${definition.slug}`}
            className="inline-flex min-h-11 items-center gap-2 text-body text-primary underline-offset-4 hover:underline"
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            Ver el histórico de {definition.name.toLowerCase()}
          </Link>
          <Link
            href="/valores-legales"
            className="inline-flex min-h-11 items-center text-body text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          >
            Todos los valores legales
          </Link>
        </div>

        <p className="mt-8 inline-flex items-start gap-2 rounded-xl border border-warning/40 bg-warning-soft p-4 text-small text-warning-soft-foreground">
          <ShieldAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          Dato informativo. Antes de liquidar nómina o declarar impuestos, confirma
          la norma vigente y consulta a un profesional.
        </p>
      </Container>
    </>
  );
}
