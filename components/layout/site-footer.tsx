import Link from "next/link";
import {
  ExternalLink,
  Globe,
  Info,
  Mail,
  Rss,
  Send,
  type LucideIcon,
} from "lucide-react";

import { Container } from "@/components/layout/container";
import { Logo } from "@/components/layout/logo";
import { Button } from "@/components/ui/button";
import { siteConfig } from "@/lib/site";

const socialIcons: Record<string, LucideIcon> = {
  globe: Globe,
  mail: Mail,
  rss: Rss,
  send: Send,
  external: ExternalLink,
};

const footerLinkClass =
  "inline-flex min-h-11 items-center rounded-sm text-small text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card";

/**
 * Pie de página público (Server Component).
 *
 * Columnas: marca + contacto + redes, categorías, calculadoras populares,
 * institucional y legal. Incluye el aviso de responsabilidad y la nota de
 * vigencia de parámetros. Los enlaces legales e institucionales apuntan a las
 * páginas administrables del sitio.
 */
function SiteFooter() {
  const year = new Date().getFullYear();
  const { social } = siteConfig;

  return (
    <footer className="mt-auto border-t border-border bg-card">
      <Container className="py-12 lg:py-16">
        <div className="grid gap-10 lg:grid-cols-12">
          {/* Marca, contacto y redes */}
          <div className="space-y-5 lg:col-span-4">
            <Link
              href="/"
              aria-label={`${siteConfig.name} — Inicio`}
              className="inline-flex rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
            >
              <Logo showTagline />
            </Link>

            <p className="max-w-sm text-small leading-relaxed text-muted-foreground">
              {siteConfig.description}
            </p>

            <div className="space-y-2">
              <h2 className="text-caption font-semibold tracking-wide text-foreground uppercase">
                Contacto
              </h2>
              <a
                href={`mailto:${siteConfig.contactEmail}`}
                className="link inline-flex min-h-11 items-center gap-2 text-small"
              >
                <Mail aria-hidden="true" className="size-4" />
                {siteConfig.contactEmail}
              </a>
              <p className="text-caption text-muted-foreground">
                {siteConfig.contactResponseTime}
              </p>
            </div>

            {social.length > 0 ? (
              <div className="space-y-2">
                <h2 className="text-caption font-semibold tracking-wide text-foreground uppercase">
                  Redes
                </h2>
                <ul className="flex flex-wrap items-center gap-1">
                  {social.map((item) => {
                    const Icon = socialIcons[item.icon] ?? Globe;
                    return (
                      <li key={item.href}>
                        <a
                          href={item.href}
                          className="inline-flex size-11 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <Icon aria-hidden="true" className="size-5" />
                          <span className="sr-only">
                            {item.label} (se abre en una pestaña nueva)
                          </span>
                        </a>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : null}
          </div>

          {/* Columnas de enlaces */}
          <div className="grid gap-8 sm:grid-cols-2 lg:col-span-8 lg:grid-cols-4 lg:gap-6">
            {siteConfig.footerColumns.map((column) => (
              <nav
                key={column.title}
                aria-labelledby={`footer-${column.title.replace(/\s+/g, "-").toLowerCase()}`}
              >
                <h2
                  id={`footer-${column.title.replace(/\s+/g, "-").toLowerCase()}`}
                  className="mb-3 text-caption font-semibold tracking-wide text-foreground uppercase"
                >
                  {column.title}
                </h2>
                <ul className="flex flex-col">
                  {column.links.map((link) => (
                    <li key={`${column.title}-${link.href}`}>
                      <Link href={link.href} className={footerLinkClass}>
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
            ))}
          </div>
        </div>

        {/* Aviso de responsabilidad */}
        <div
          role="note"
          aria-labelledby="footer-disclaimer-title"
          className="mt-12 rounded-lg border border-border bg-background p-4 sm:p-5"
        >
          <div className="flex items-start gap-3">
            <Info
              aria-hidden="true"
              className="mt-0.5 size-5 shrink-0 text-muted-foreground"
            />
            <div className="space-y-1.5">
              <h2
                id="footer-disclaimer-title"
                className="text-small font-semibold text-foreground"
              >
                Aviso de responsabilidad
              </h2>
              <p className="text-small leading-relaxed text-muted-foreground">
                {siteConfig.disclaimer}
              </p>
              <p className="text-caption leading-relaxed text-muted-foreground">
                {siteConfig.legalNote}
              </p>
            </div>
          </div>
        </div>
      </Container>

      <div className="border-t border-border">
        <Container className="flex flex-col items-start justify-between gap-3 py-6 sm:flex-row sm:items-center">
          <p className="text-caption text-muted-foreground">
            © {year} {siteConfig.name}. Todos los derechos reservados.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              asChild
              variant="link"
              size="default"
              className="px-0 text-caption"
            >
              <Link href="/paginas/privacidad">Aviso de privacidad</Link>
            </Button>
            <span aria-hidden="true" className="text-border-strong">
              ·
            </span>
            <Button
              asChild
              variant="link"
              size="default"
              className="px-0 text-caption"
            >
              <Link href="/paginas/terminos">Términos y condiciones</Link>
            </Button>
          </div>
        </Container>
      </div>
    </footer>
  );
}

export { SiteFooter };
