import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CalendarPlus, Compass, TrendingUp } from "lucide-react";

import { Container } from "@/components/layout/container";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { CalculatorGrid } from "@/features/calculators/components/calculator-card";
import { CalculatorIcon } from "@/features/calculators/icon-map";
import {
  faqPageNode,
  organizationNode,
  websiteNode,
} from "@/features/calculators/jsonld";
import { ArticleCard } from "@/features/articles/components/article-card";
import { AdSlotPlaceholder } from "@/features/public/components/ad-slot-placeholder";
import { BenefitsSection } from "@/features/public/components/benefits-section";
import { EmptyState } from "@/features/public/components/empty-state";
import { FaqList } from "@/features/public/components/faq-list";
import { HomeHero } from "@/features/public/components/home-hero";
import { IndicatorGrid } from "@/features/public/components/indicator-grid";
import { JsonLd } from "@/features/public/components/json-ld";
import { homeFaqs } from "@/features/public/home-content";
import { getHomePageData } from "@/services/public/content.service";
import { siteConfig } from "@/lib/site";
import { cn } from "@/lib/utils";

/** ISR: la portada se regenera cada hora y al publicar contenido (revalidatePath). */
export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Calculadoras gratuitas para Colombia",
  description:
    "Calcula tu salario, prestaciones sociales, impuestos, créditos y mucho más con nuestras herramientas gratuitas. Fórmulas verificables y parámetros legales con fuente.",
  alternates: { canonical: `${siteConfig.url}/` },
  openGraph: {
    type: "website",
    locale: "es_CO",
    siteName: siteConfig.name,
    url: `${siteConfig.url}/`,
    title: "Calculadoras gratuitas para Colombia · CalculaCO",
    description:
      "Calcula tu salario, prestaciones sociales, impuestos, créditos y mucho más con nuestras herramientas gratuitas.",
  },
  twitter: {
    card: "summary_large_image",
    title: "Calculadoras gratuitas para Colombia · CalculaCO",
    description:
      "Calcula tu salario, prestaciones sociales, impuestos, créditos y mucho más con nuestras herramientas gratuitas.",
  },
};

/**
 * Home pública (ISR).
 *
 * Todos los bloques salen de PostgreSQL: calculadoras destacadas y recientes,
 * categorías, indicadores (con fuente y fecha o «pendiente de actualización») y
 * artículos publicados. Los espacios publicitarios son marcadores locales;
 * AdSense está desactivado por defecto.
 */
export default async function HomePage() {
  const data = await getHomePageData();

  const popularTerms = data.featured.map((calculator) =>
    calculator.name.replace(/^Calculadora (de|del) /i, ""),
  );

  const website = {
    ...websiteNode(),
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${siteConfig.url}/buscar?q={search_term_string}`,
      },
      "query-input": "required name=search_term_string",
    },
  };

  const faqNode = faqPageNode(homeFaqs);

  return (
    <>
      <JsonLd
        nodes={[website, organizationNode(), ...(faqNode ? [faqNode] : [])]}
      />

      <HomeHero
        popularTerms={popularTerms}
        totalCalculators={data.totalCalculators}
        totalCategories={data.categories.length}
      />

      <Container className="space-y-16 py-12 sm:py-16">
        {/* Calculadoras más populares */}
        <section aria-labelledby="populares">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2
                id="populares"
                className="text-h2 font-semibold text-foreground"
              >
                Calculadoras más populares
              </h2>
              <p className="mt-2 max-w-2xl text-body text-muted-foreground">
                Las herramientas destacadas del catálogo. Cada una muestra su
                fecha de revisión y las fuentes de los parámetros que aplica.
              </p>
            </div>
            <Link
              href="/calculadoras"
              className="inline-flex min-h-11 items-center gap-1 text-small font-medium text-primary underline-offset-4 hover:underline"
            >
              Ver todas
              <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          </div>

          <div className="mt-6">
            {data.featured.length > 0 ? (
              <CalculatorGrid calculators={data.featured} />
            ) : (
              <EmptyState
                title="Calculadoras en preparación"
                description="Todavía no hay calculadoras publicadas. Estamos verificando los parámetros legales antes de abrir cada herramienta."
              />
            )}
          </div>
        </section>

        {/* Categorías */}
        <section aria-labelledby="categorias">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2
                id="categorias"
                className="text-h2 font-semibold text-foreground"
              >
                Categorías de herramientas
              </h2>
              <p className="mt-2 max-w-2xl text-body text-muted-foreground">
                Organiza tu búsqueda por área: laboral, financiera, tributaria y
                herramientas de uso diario.
              </p>
            </div>
            <Link
              href="/categorias"
              className="inline-flex min-h-11 items-center gap-1 text-small font-medium text-primary underline-offset-4 hover:underline"
            >
              Ver categorías
              <Compass aria-hidden="true" className="size-4" />
            </Link>
          </div>

          <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {data.categories.map((category) => (
              <li key={category.slug} className="h-full">
                <Link
                  href={`/calculadoras/${category.slug}`}
                  className="group flex h-full flex-col rounded-xl border border-border bg-card p-5 shadow-soft transition-colors hover:border-primary/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                >
                  <span className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <CalculatorIcon name={category.icon} className="size-5" />
                  </span>
                  <h3 className="mt-4 text-h4 font-semibold text-foreground">
                    {category.name}
                  </h3>
                  {category.description ? (
                    <p className="mt-2 line-clamp-3 text-small leading-relaxed text-muted-foreground">
                      {category.description}
                    </p>
                  ) : null}
                  <span className="mt-auto pt-4 text-caption text-muted-foreground">
                    {category.publishedCount === 1
                      ? "1 calculadora publicada"
                      : `${category.publishedCount} calculadoras publicadas`}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <AdSlotPlaceholder position="between-sections" format="banner" />

        {/* Recientemente añadidas */}
        <section aria-labelledby="recientes">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2
                id="recientes"
                className="text-h2 font-semibold text-foreground"
              >
                Herramientas recientemente añadidas
              </h2>
              <p className="mt-2 max-w-2xl text-body text-muted-foreground">
                Las últimas publicaciones del catálogo, ordenadas por fecha real
                de publicación.
              </p>
            </div>
            <span className="inline-flex items-center gap-1 text-caption text-muted-foreground">
              <CalendarPlus aria-hidden="true" className="size-4" />
              Actualizado con cada publicación
            </span>
          </div>

          <div className="mt-6">
            {data.recent.length > 0 ? (
              <CalculatorGrid calculators={data.recent} />
            ) : (
              <p className="rounded-xl border border-border bg-card p-6 text-body text-muted-foreground">
                Aún no hay publicaciones recientes.
              </p>
            )}
          </div>
        </section>

        {/* Indicadores económicos */}
        <section aria-labelledby="indicadores">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2
                id="indicadores"
                className="text-h2 font-semibold text-foreground"
              >
                Indicadores económicos
              </h2>
              <p className="mt-2 max-w-2xl text-body text-muted-foreground">
                Valores de referencia con fuente oficial y fecha de
                actualización. Si un valor no está corroborado, se muestra como
                pendiente: no publicamos cifras estimadas.
              </p>
            </div>
            <span className="inline-flex items-center gap-1 text-caption text-muted-foreground">
              <TrendingUp aria-hidden="true" className="size-4" />
              Fuente y vigencia visibles
            </span>
          </div>

          <div className="mt-6">
            <IndicatorGrid indicators={data.indicators} />
          </div>
        </section>

        {/* Guías y artículos */}
        <section aria-labelledby="guias-articulos">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2
                id="guias-articulos"
                className="text-h2 font-semibold text-foreground"
              >
                Guías y artículos destacados
              </h2>
              <p className="mt-2 max-w-2xl text-body text-muted-foreground">
                Explicaciones prácticas para interpretar tus resultados y tomar
                mejores decisiones.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/guias"
                className="inline-flex min-h-11 items-center text-small font-medium text-primary underline-offset-4 hover:underline"
              >
                Ver guías
              </Link>
              <Link
                href="/blog"
                className="inline-flex min-h-11 items-center text-small font-medium text-primary underline-offset-4 hover:underline"
              >
                Ver blog
              </Link>
            </div>
          </div>

          <div className="mt-6">
            {data.articles.length > 0 ? (
              <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {data.articles.map((article) => (
                  <li key={article.slug} className="h-full">
                    <ArticleCard article={article} />
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                title="Aún no hay artículos publicados"
                description="Estamos preparando guías y explicaciones para acompañar las calculadoras. Mientras tanto, puedes explorar el catálogo."
              />
            )}
          </div>
        </section>

        {/* Preguntas frecuentes */}
        <section aria-labelledby="faq">
          <div className="max-w-2xl">
            <h2 id="faq" className="text-h2 font-semibold text-foreground">
              Preguntas frecuentes
            </h2>
            <p className="mt-2 text-body text-muted-foreground">
              Cómo funcionan las calculadoras, de dónde salen los parámetros y
              qué hacemos con tus datos.
            </p>
          </div>
          <FaqList items={homeFaqs} className="mt-6" />
        </section>

        <div className="rounded-xl border border-border bg-card p-6">
          <Badge variant="info">Siempre gratis</Badge>
          <h2 className="mt-3 text-h3 font-semibold text-foreground">
            Empieza por la calculadora que necesitas
          </h2>
          <p className="mt-2 max-w-2xl text-body text-muted-foreground">
            Si no sabes por dónde empezar, prueba el buscador o revisa las
            herramientas más consultadas. Si una calculadora no está disponible,
            puedes sugerirla desde la página de contacto.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link
              href="/calculadoras"
              className={cn(buttonVariants({ size: "lg" }))}
            >
              Explorar el catálogo
            </Link>
            <Link
              href="/contacto"
              className={cn(buttonVariants({ variant: "outline", size: "lg" }))}
            >
              Sugerir una calculadora
            </Link>
          </div>
        </div>
      </Container>

      <BenefitsSection />
    </>
  );
}
