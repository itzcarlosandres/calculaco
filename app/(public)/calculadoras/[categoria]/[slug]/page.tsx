import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, CalendarCheck, ShieldCheck } from "lucide-react";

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
import { getLegalValuePageByParameterKey } from "@/features/legal-values/parameters";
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
type PageProps = {
  params: Promise<RouteParams>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const DEFAULT_DISCLAIMER =
  "Los resultados son orientativos y no sustituyen asesoría profesional, contable, jurídica o financiera.";

/**
 * Valores compartidos por URL (`?monto=200000&modo=agregar`).
 *
 * Solo se aceptan los nombres de campo del motor, con longitud acotada. Los datos
 * NO se guardan en el servidor: viven en el enlace y se recalculan en cada visita.
 */
function readSharedValues(
  fields: readonly { name: string }[],
  searchParams: Record<string, string | string[] | undefined>,
): Record<string, string> {
  const allowed = new Set(fields.map((field) => field.name));
  const shared: Record<string, string> = {};

  for (const [key, raw] of Object.entries(searchParams)) {
    if (!allowed.has(key)) continue;
    const value = Array.isArray(raw) ? raw[0] : raw;
    if (typeof value !== "string") continue;
    const trimmed = value.trim().slice(0, 40);
    if (trimmed.length > 0) shared[key] = trimmed;
  }

  return shared;
}

/** Fecha de cálculo para un periodo compartido (año actual o 31-dic del año). */
function resolveSharedDate(period: string): string {
  const today = todayBogotaISO();
  const currentYear = today.slice(0, 4);
  if (!/^\d{4}$/.test(period)) return today;
  return period >= currentYear ? today : `${period}-12-31`;
}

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

export default async function CalculatorPage({ params, searchParams }: PageProps) {
  const { categoria, slug } = await params;
  const query = await searchParams;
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
  // Los valores pueden venir compartidos por URL (enlace de un cálculo).
  const parameterLinks = [
    ...new Map(
      definition.params
        .map((requirement) => getLegalValuePageByParameterKey(requirement.key))
        .filter((page): page is NonNullable<typeof page> => page !== null)
        .map((page) => [page.slug, { name: page.name, slug: page.slug }] as const),
    ).values(),
  ];

  const sharedValues = readSharedValues(definition.fields, query);
  const sharedPeriod =
    typeof query.periodo === "string" && /^\d{4}$/.test(query.periodo)
      ? query.periodo
      : null;

  const initialValues = { ...buildDefaultValues(definition.fields), ...sharedValues };
  const activeSnapshot = sharedPeriod
    ? await getLegalParameterSnapshot(resolveSharedDate(sharedPeriod))
    : snapshot;
  const executedInitial = executeCalculator({
    definition,
    rawValues: initialValues,
    snapshot: activeSnapshot,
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
            initialValues={initialValues}
            initialPeriod={sharedPeriod ?? String(currentYear)}
            snapshot={activeSnapshot}
          />
        </div>

        <div className="mt-14 print:mt-6">
          <CalculatorContentSections definition={definition} />
        </div>

        {parameterLinks.length > 0 && (
          <section aria-labelledby="valores-oficiales" className="mt-10 print:hidden">
            <h2 id="valores-oficiales" className="text-h2 font-semibold text-foreground">
              Valores oficiales que usa esta calculadora
            </h2>
            <p className="mt-1 max-w-3xl text-small text-muted-foreground">
              Consulta el valor vigente y el histórico por año, con la norma y la
              fuente oficial de cada dato.
            </p>
            <ul className="mt-4 flex flex-wrap gap-2">
              {parameterLinks.map((parameter) => (
                <li key={parameter.slug}>
                  <Link
                    href={`/valores-legales/${parameter.slug}`}
                    className="inline-flex min-h-11 items-center gap-1 rounded-full border border-border bg-card px-4 text-small font-medium text-foreground transition-colors hover:border-primary/40 hover:text-primary"
                  >
                    {parameter.name} por año
                    <ArrowRight aria-hidden="true" className="size-4" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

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
