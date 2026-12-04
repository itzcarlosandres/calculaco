import Link from "next/link";

import { Container } from "@/components/layout/container";
import { Logo } from "@/components/layout/logo";
import { MobileNav } from "@/components/layout/mobile-nav";
import { PrimaryNav } from "@/components/layout/primary-nav";
import { SiteSearch } from "@/components/layout/site-search";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { buttonVariants } from "@/components/ui/button";
import { siteConfig } from "@/lib/site";
import { cn } from "@/lib/utils";

/**
 * Header público de CalculaCO (Server Component).
 *
 * Contiene la marca, la navegación principal, el buscador GET `/buscar`, el
 * selector de tema y el menú móvil. Es fijo en la parte superior con altura
 * constante para evitar CLS; en pantallas pequeñas el buscador y la navegación
 * se trasladan al menú lateral.
 */
function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 w-full border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
      <Container className="flex h-16 items-center justify-between gap-4">
        <div className="flex items-center gap-6">
          {/* Sin `aria-label`: el nombre accesible se calcula del contenido visible
              («CalculaCO» + eslogan), evitando el desajuste etiqueta/contenido que
              señala axe (label-content-name-mismatch). */}
          <Link
            href="/"
            className="rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            <Logo showTagline={false} />
          </Link>

          <PrimaryNav className="hidden lg:block" />
        </div>

        <div className="flex items-center gap-2">
          <div className="hidden w-56 md:block lg:w-64">
            <SiteSearch id="header-site-search" />
          </div>

          <div className="hidden sm:block">
            <ThemeToggle />
          </div>

          <Link
            href={siteConfig.headerActions.cta.href}
            className={cn(
              buttonVariants({ variant: "outline", size: "default" }),
              "hidden xl:inline-flex",
            )}
          >
            {siteConfig.headerActions.cta.label}
          </Link>

          <MobileNav />
        </div>
      </Container>
    </header>
  );
}

export { SiteHeader };
