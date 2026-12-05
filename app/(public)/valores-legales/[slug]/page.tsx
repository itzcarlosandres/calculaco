import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, CalendarDays, ExternalLink, ShieldAlert } from "lucide-react";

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
  getLegalValuePage,
} from "@/services/legal-values.service";

export const revalidate = 3600;

type PageProps = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return LEGAL_VALUE_PAGES.map((page) => ({ slug: page.slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const page = await getLegalValuePage(slug);

  if (!page) {
    return { title: "Valor legal no encontrado", robots: { index: false, follow: false } };
  }

  return buildPageMetadata({
    title: `${page.definition.title} en Colombia`,
    description: page.definition.seoDescription,
    path: `/valores-legales/${slug}`,
  });
}

export default async function LegalValueDetailPage({ params }: PageProps) {
  const { slug } = await params;
  const page = await getLegalValuePage(slug);

  if (!page) notFound();

  const { definition, versions, current, years, updatedAt } = page;
  const path = `/valores-legales/${definition.slug}`;
  const others = LEGAL_VALUE_PAGES.filter((item) => item.slug !== definition.slug).slice(0, 4);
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

  const breadcrumbs = [
    { name: "Inicio", url: siteConfig.url },
    { name: "Valores legales", url: `${siteConfig.url}/valores-legales` },
    { name: definition.name, url: `${siteConfig.url}${path}` },
  ];

  const webPage = {
    "@type": "WebPage",
    name: `${definition.title} en Colombia`,
    description: definition.seoDescription,
    url: `${siteConfig.url}${path}`,
    dateModified: updatedAt.toISOString().slice(0, 10),
    inLanguage: siteConfig.locale,
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: jsonLdGraph([breadcrumbList(breadcrumbs), webPage]),
        }}
      />

      <Container className="py-10 sm:py-14">
        <PageBreadcrumbs
          items={[
            { name: "Inicio", href: "/" },
            { name: "Valores legales", href: "/valores-legales" },
            { name: definition.name },
          ]}
        />

        <header className="mt-4">
          <h1 className="text-h1 font-bold tracking-tight text-foreground">
            {definition.title} en Colombia
          </h1>
          <p className="mt-3 max-w-3xl text-body text-muted-foreground">
            {definition.intro}
          </p>
        </header>

        <section
          aria-labelledby="valor-vigente"
          className="mt-8 grid gap-4 rounded-xl border border-border bg-card p-6 shadow-soft sm:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] sm:items-center"
        >
          <div>
            <h2
              id="valor-vigente"
              className="text-small font-semibold tracking-wide text-muted-foreground uppercase"
            >
              Valor vigente
            </h2>
            <p className="mt-1 text-3xl font-semibold tracking-tight tabular-nums text-foreground">
              {formatLegalValue(current?.value ?? null, definition.unit)}
            </p>
            {current && (
              <p className="mt-1 inline-flex items-center gap-1.5 text-small text-muted-foreground">
                <CalendarDays aria-hidden="true" className="size-4" />
                Desde {current.validFrom}
                {current.validTo ? ` hasta ${current.validTo}` : " (vigente)"}
              </p>
            )}
          </div>

          <dl className="space-y-2 text-small">
            <div>
              <dt className="text-muted-foreground">Norma que lo fija</dt>
              <dd className="text-foreground">
                {current?.normativeRef ?? "Pendiente de verificación"}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Fuente oficial</dt>
              <dd className="text-foreground">
                {current?.sourceUrl ? (
                  <a
                    href={current.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="inline-flex items-center gap-1 text-primary underline-offset-4 hover:underline"
                  >
                    {current.sourceName ?? "Consultar fuente"}
                    <ExternalLink aria-hidden="true" className="size-3.5" />
                  </a>
                ) : (
                  (current?.sourceName ?? "Pendiente de verificación")
                )}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Última verificación</dt>
              <dd className="text-foreground">{current?.verifiedAt ?? "—"}</dd>
            </div>
          </dl>
        </section>

        <section aria-labelledby="historico" className="mt-10">
          <h2 id="historico" className="text-h2 font-semibold text-foreground">
            Histórico por año
          </h2>
          <p className="mt-1 max-w-3xl text-small text-muted-foreground">
            {definition.whyItMatters}
          </p>

          <div className="mt-4 overflow-x-auto rounded-xl border border-border bg-card">
            <table className="w-full border-collapse text-body">
              <caption className="sr-only">
                Valores de {definition.name} por año con su vigencia y fuente
              </caption>
              <thead className="bg-surface text-left">
                <tr>
                  <th scope="col" className="px-4 py-3 text-small font-semibold">
                    Año
                  </th>
                  <th scope="col" className="px-4 py-3 text-small font-semibold">
                    Valor
                  </th>
                  <th scope="col" className="px-4 py-3 text-small font-semibold">
                    Vigencia
                  </th>
                  <th scope="col" className="px-4 py-3 text-small font-semibold">
                    Estado
                  </th>
                </tr>
              </thead>
              <tbody>
                {versions.map((version) => (
                  <tr key={version.id} className="border-t border-border">
                    <th scope="row" className="px-4 py-3 text-left font-medium">
                      <Link
                        href={`${path}/${version.year}`}
                        className="text-primary underline-offset-4 hover:underline"
                      >
                        {version.year}
                      </Link>
                    </th>
                    <td className="px-4 py-3 tabular-nums">
                      {formatLegalValue(version.verified ? version.value : null, definition.unit)}
                    </td>
                    <td className="px-4 py-3 text-small text-muted-foreground">
                      {version.validFrom}
                      {version.validTo ? ` → ${version.validTo}` : " → vigente"}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={version.verified ? "success" : "warning"}>
                        {version.verified ? "Verificado" : "Pendiente"}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="mt-3 text-small text-muted-foreground">
            Años disponibles: {years.join(", ")}. Los valores solo se publican
            cuando están verificados con fuente oficial, según la{" "}
            <Link
              href="/paginas/metodologia-de-calculo"
              className="text-primary underline-offset-4 hover:underline"
            >
              metodología de cálculo
            </Link>
            .
          </p>
        </section>

        {related.length > 0 && (
          <section aria-labelledby="calculadoras" className="mt-10">
            <h2 id="calculadoras" className="text-h2 font-semibold text-foreground">
              Calculadoras que usan este valor
            </h2>
            <ul className="mt-4 flex flex-wrap gap-2">
              {related.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="inline-flex min-h-11 items-center gap-1 rounded-full border border-border bg-card px-4 text-small font-medium text-foreground transition-colors hover:border-primary/40 hover:text-primary"
                  >
                    {item.name}
                    <ArrowRight aria-hidden="true" className="size-4" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <nav aria-label="Otros valores legales" className="mt-12 border-t border-border pt-6">
          <h2 className="text-h3 font-semibold text-foreground">Otros valores</h2>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {others.map((item) => (
              <li key={item.slug}>
                <Link
                  href={`/valores-legales/${item.slug}`}
                  className="inline-flex min-h-11 items-center text-body text-primary underline-offset-4 hover:underline"
                >
                  {item.title}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <p className="mt-8 inline-flex items-start gap-2 rounded-xl border border-warning/40 bg-warning-soft p-4 text-small text-warning-soft-foreground">
          <ShieldAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          Verifica siempre la norma vigente antes de liquidar nómina o declarar
          impuestos. Este valor es informativo y no sustituye asesoría profesional.
        </p>
      </Container>
    </>
  );
}
