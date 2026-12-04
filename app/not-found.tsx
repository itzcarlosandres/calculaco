import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Calculator, LifeBuoy, Mail, Search } from "lucide-react";

import { Container } from "@/components/layout/container";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { SiteSearch } from "@/components/layout/site-search";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { siteConfig } from "@/lib/site";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Página no encontrada",
  description:
    "La página que buscas no existe o cambió de dirección. Explora las calculadoras y guías de CalculaCO.",
  robots: { index: false, follow: true },
};

const suggestedLinks = [
  {
    label: "Liquidación laboral",
    href: "/calculadoras/laboral/liquidacion-laboral",
  },
  {
    label: "Prima de servicios",
    href: "/calculadoras/laboral/prima-de-servicios",
  },
  { label: "Cesantías", href: "/calculadoras/laboral/cesantias" },
  { label: "IVA", href: "/calculadoras/tributaria/iva" },
  { label: "Préstamos", href: "/calculadoras/financiera/prestamos" },
  { label: "Porcentajes", href: "/calculadoras/financiera/porcentajes" },
];

/**
 * Página 404 personalizada y accesible. Mantiene la navegación del sitio para
 * que el usuario pueda recuperar el rumbo, ofrece el buscador y atajos a las
 * calculadoras más consultadas.
 */
export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main
        id="contenido-principal"
        tabIndex={-1}
        className="flex-1 outline-none"
      >
        <Container size="narrow" className="py-16 sm:py-24">
          <div className="flex flex-col items-start gap-6">
            <Badge variant="outline" className="gap-1.5">
              <Search aria-hidden="true" />
              Error 404
            </Badge>

            <div className="space-y-3">
              <h1 className="text-h1 text-balance text-foreground">
                No encontramos esta página
              </h1>
              <p className="max-w-prose text-lead text-pretty text-muted-foreground">
                El enlace que abriste no existe o la dirección cambió. Revisa la
                URL o usa una de las rutas de abajo para continuar.
              </p>
            </div>

            <SiteSearch
              id="not-found-site-search"
              className="w-full max-w-md"
            />

            <div className="flex flex-wrap items-center gap-3">
              <Link href="/" className={cn(buttonVariants({ size: "default" }))}>
                <ArrowLeft aria-hidden="true" />
                Volver al inicio
              </Link>
              <Link
                href="/calculadoras"
                className={cn(
                  buttonVariants({ variant: "outline", size: "default" }),
                )}
              >
                <Calculator aria-hidden="true" />
                Ver calculadoras
              </Link>
              <Link
                href="/contacto"
                className={cn(
                  buttonVariants({ variant: "ghost", size: "default" }),
                )}
              >
                <LifeBuoy aria-hidden="true" />
                Reportar un enlace roto
              </Link>
            </div>

            <div className="mt-4 w-full space-y-3 border-t border-border pt-6">
              <h2 className="text-h4 text-foreground">
                Calculadoras populares
              </h2>
              <ul className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
                {suggestedLinks.map((link) => (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      className="inline-flex min-h-11 items-center text-small text-primary underline-offset-4 hover:underline"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <p className="flex items-start gap-2 text-small text-muted-foreground">
              <Mail aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              <span>
                Si llegaste aquí desde un enlace interno, escríbenos a{" "}
                <a
                  href={`mailto:${siteConfig.contactEmail}`}
                  className="link"
                >
                  {siteConfig.contactEmail}
                </a>
                .
              </span>
            </p>
          </div>
        </Container>
      </main>
      <SiteFooter />
    </>
  );
}
