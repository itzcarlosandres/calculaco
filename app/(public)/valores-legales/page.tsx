import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BadgeCheck, CalendarDays, ShieldAlert } from "lucide-react";

import { Container } from "@/components/layout/container";
import { PageBreadcrumbs } from "@/features/public/components/page-breadcrumbs";
import { buildPageMetadata } from "@/features/public/metadata";
import { breadcrumbList, jsonLdGraph } from "@/features/calculators/jsonld";
import { Badge } from "@/components/ui/badge";
import { siteConfig } from "@/lib/site";
import {
  formatLegalValue,
  listLegalValuePages,
} from "@/services/legal-values.service";

export const revalidate = 3600;

const PATH = "/valores-legales";

export const metadata: Metadata = buildPageMetadata({
  title: "Valores legales y económicos de Colombia por año",
  description:
    "Salario mínimo, auxilio de transporte, UVT, jornada y recargos con su valor vigente, la norma que los fija y la fuente oficial.",
  path: PATH,
});

export default async function LegalValuesIndexPage() {
  const pages = await listLegalValuePages();
  const breadcrumbs = [
    { name: "Inicio", url: siteConfig.url },
    { name: "Valores legales", url: `${siteConfig.url}${PATH}` },
  ];

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdGraph([breadcrumbList(breadcrumbs)]) }}
      />

      <Container className="py-10 sm:py-14">
        <PageBreadcrumbs
          items={[
            { name: "Inicio", href: "/" },
            { name: "Valores legales" },
          ]}
        />

        <h1 className="mt-4 text-h1 font-bold tracking-tight text-foreground">
          Valores legales y económicos de Colombia
        </h1>
        <p className="mt-3 max-w-3xl text-body text-muted-foreground">
          Los datos que mueven la nómina y los impuestos, con su valor vigente, el
          año de aplicación, la norma que los fija y la fuente oficial consultada.
          Si un año no está verificado, lo decimos: no mostramos cifras sin
          respaldo.
        </p>

        <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {pages.map((page) => {
            const { definition, current } = page;
            const verified = current?.verified ?? false;

            return (
              <li key={definition.slug} className="h-full">
                <Link
                  href={`${PATH}/${definition.slug}`}
                  className="group flex h-full flex-col rounded-xl border border-border bg-card p-5 shadow-soft transition-colors hover:border-primary/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="text-h4 font-semibold text-foreground group-hover:text-primary">
                      {definition.name}
                    </h2>
                    <Badge variant={verified ? "success" : "warning"}>
                      {verified ? (
                        <>
                          <BadgeCheck aria-hidden="true" className="size-3.5" />
                          Verificado
                        </>
                      ) : (
                        <>
                          <ShieldAlert aria-hidden="true" className="size-3.5" />
                          Pendiente
                        </>
                      )}
                    </Badge>
                  </div>

                  <p className="mt-3 text-3xl font-semibold tracking-tight tabular-nums text-foreground">
                    {formatLegalValue(current?.value ?? null, definition.unit)}
                  </p>

                  {current && (
                    <p className="mt-1 inline-flex items-center gap-1.5 text-small text-muted-foreground">
                      <CalendarDays aria-hidden="true" className="size-4" />
                      Vigente desde {current.validFrom}
                    </p>
                  )}

                  <p className="mt-3 line-clamp-2 text-small text-muted-foreground">
                    {definition.description}
                  </p>

                  <span className="mt-auto inline-flex items-center gap-1 pt-4 text-small font-medium text-primary">
                    Histórico por año
                    <ArrowRight
                      aria-hidden="true"
                      className="size-4 transition-transform group-hover:translate-x-0.5"
                    />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>

        <p className="mt-10 rounded-xl border border-border bg-surface p-4 text-small text-muted-foreground">
          Los valores se actualizan cuando la fuente oficial publica el cambio del
          año. Cada cifra indica su norma y su fecha de verificación; esta sección
          forma parte de la{" "}
          <Link
            href="/paginas/metodologia-de-calculo"
            className="text-primary underline-offset-4 hover:underline"
          >
            metodología de cálculo
          </Link>
          .
        </p>
      </Container>
    </>
  );
}
