import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarCheck, ShieldCheck } from "lucide-react";

import { Container } from "@/components/layout/container";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { CalculatorCard } from "@/features/calculators/components/calculator-card";
import { CalculatorContentSections } from "@/features/calculators/components/calculator-content-sections";
import { CalculatorIcon } from "@/features/calculators/icon-map";
import { CalculatorRunner } from "@/features/calculators/components/calculator-runner";
import { buildDefaultValues } from "@/features/calculators/defaults";
import { executeCalculator } from "@/features/calculators/execute";
import {
  breadcrumbList,
  calculatorPageNode,
  faqPageNode,
  jsonLdGraph,
} from "@/features/calculators/jsonld";
import { todayBogotaISO } from "@/lib/dates";
import { formatCivilDate } from "@/lib/format";
import { siteConfig } from "@/lib/site";
import {
  getLegalParameterSnapshot,
  getLegalParameterYears,
} from "@/services/legal-parameters.service";
import {
  getPublicCalculatorByRoute,
  listCalculatorRoutes,
  listRelatedCalculators,
} from "@/services/calculators.service";
import { getSetting } from "@/repositories/settings.repository";

export const revalidate = 3600;

type RouteParams = { categoria: string; slug: string };
type PageProps = { params: Promise<RouteParams> };

const DEFAULT_DISCLAIMER =
  "Los resultados son orientativos y no sustituyen asesoría profesional, contable, jurídica o financiera.";

export async function generateStaticParams() {
  const routes = await listCalculatorRoutes();
  return routes.map((route) => ({
    categoria: route.categorySlug,
    slug: route.slug,
  }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { categoria, slug } = await params;
  const calculator = await getPublicCalculatorByRoute(categoria, slug);

  if (!calculator) {
    return {
      title: "Calculadora no encontrada",
      robots: { index: false, follow: false },
    };
  }

  const title = calculator.seoTitle ?? `${calculator.name} · CalculaCO`;
  const description =
    calculator.seoDescription ??
    calculator.shortDescription.slice(0, 160);
  const url = `${siteConfig.url}/calculadoras/${calculator.category.slug}/${calculator.slug}`;

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title,
      description,
      url,
      type: "website",
      locale: "es_CO",
      siteName: siteConfig.name,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
  };
}

export default async function CalculatorPage({ params }: PageProps) {
  const { categoria, slug } = await params;
  const calculator = await getPublicCalculatorByRoute(categoria, slug);

  if (!calculator) notFound();

  const [related, parameterYears, disclaimer, snapshot] = await Promise.all([
    listRelatedCalculators(calculator.id),
    getLegalParameterYears(),
    getSetting<string>("calculators.disclaimer", DEFAULT_DISCLAIMER),
    getLegalParameterSnapshot(todayBogotaISO()),
  ]);

  const definition = calculator.definition;
  const currentYear = Number(todayBogotaISO().slice(0, 4));
  const periods = buildPeriods(parameterYears, currentYear);

  // Resultado inicial calculado en el servidor: llega en el HTML, sin parpadeo ni
  // petición extra en el primer render (mejor LCP y mejor INP percibido).
  // Si el formulario necesita datos que aún no existen (fechas, por ejemplo), no
  // se envía un error: el usuario ve el formulario y un aviso para completarlo.
  const executedInitial = executeCalculator({
    definition,
    rawValues: buildDefaultValues(definition.fields),
    snapshot,
  });
  const initialResult = executedInitial.ok ? executedInitial : null;
  const canonical = `${siteConfig.url}/calculadoras/${calculator.category.slug}/${calculator.slug}`;
  const reviewedAt = calculator.lastReviewedAt
    ? calculator.lastReviewedAt.toISOString().slice(0, 10)
    : definition.lastReviewedAt;

  const breadcrumbs = [
    { name: "Inicio", url: siteConfig.url },
    { name: "Calculadoras", url: `${siteConfig.url}/calculadoras` },
    {
      name: calculator.category.name,
      url: `${siteConfig.url}/calculadoras/${calculator.category.slug}`,
    },
    { name: calculator.name, url: canonical },
  ];

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: jsonLdGraph([
            breadcrumbList(breadcrumbs),
            faqPageNode(definition.faqs),
            calculatorPageNode({
              name: calculator.name,
              description: calculator.shortDescription,
              url: canonical,
              lastReviewedAt: reviewedAt,
              categoryName: calculator.category.name,
            }),
          ]),
        }}
      />

      <Container className="py-8 sm:py-12">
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
              <BreadcrumbLink href={`/calculadoras/${calculator.category.slug}`}>
                {calculator.category.name}
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage>{calculator.name}</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>

        <header className="mt-5 print:mt-0">
          <div className="flex items-center gap-3">
            <span className="flex size-11 items-center justify-center rounded-xl bg-primary/10 text-primary print:hidden">
              <CalculatorIcon name={calculator.icon} className="size-6" />
            </span>
            <h1 className="text-h1 font-bold tracking-tight text-foreground">
              {definition.heading ?? calculator.name}
            </h1>
          </div>
          <p className="mt-3 max-w-3xl text-body text-muted-foreground">
            {calculator.longDescription ?? calculator.shortDescription}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-small text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <CalendarCheck aria-hidden="true" className="size-4" />
              Última revisión: {formatCivilDate(reviewedAt)}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck aria-hidden="true" className="size-4" />
              Fórmulas deterministas verificadas
            </span>
          </div>
        </header>

        <div className="mt-8">
          <CalculatorRunner
            slug={calculator.slug}
            title={calculator.name}
            fields={definition.fields}
            periods={periods}
            defaultPeriod={String(currentYear)}
            disclaimer={disclaimer}
            initialResult={initialResult}
          />
        </div>

        <div className="mt-14 print:mt-6">
          <CalculatorContentSections definition={definition} />
        </div>

        {related.length > 0 && (
          <section aria-labelledby="relacionadas" className="mt-14 print:hidden">
            <h2 id="relacionadas" className="text-h2 font-semibold text-foreground">
              Calculadoras relacionadas
            </h2>
            <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {related.slice(0, 6).map((item) => (
                <li key={item.slug} className="h-full">
                  <CalculatorCard calculator={item} />
                </li>
              ))}
            </ul>
          </section>
        )}

        <nav
          aria-label="Navegación de la categoría"
          className="mt-12 border-t border-border pt-6 print:hidden"
        >
          <Link
            href={`/calculadoras/${calculator.category.slug}`}
            className="text-body text-primary underline-offset-4 hover:underline"
          >
            ← Volver a {calculator.category.name}
          </Link>
        </nav>
      </Container>
    </>
  );
}

function buildPeriods(years: number[], currentYear: number): number[] {
  const valid = years.filter((year) => Number.isInteger(year) && year >= 2000);
  const set = new Set<number>(valid);
  set.add(currentYear);
  return [...set].sort((a, b) => b - a);
}
