"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, Menu } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Separator } from "@/components/ui/separator";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { SiteSearch } from "@/components/layout/site-search";
import { siteConfig } from "@/lib/site";
import { cn } from "@/lib/utils";

function isActivePath(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Menú de navegación móvil basado en Sheet (Dialog). Incluye los mismos enlaces
 * que el header, el buscador, el selector de tema y acceso directo a las
 * categorías. Cada enlace cierra el panel al activarse.
 */
function MobileNav() {
  const pathname = usePathname();
  const [open, setOpen] = React.useState(false);

  // Cada enlace se envuelve en `SheetClose`, que cierra el panel al navegar.
  const linkClass = (href: string) =>
    cn(
      "flex min-h-11 items-center justify-between gap-2 rounded-md px-3 text-body font-medium transition-colors",
      isActivePath(pathname, href)
        ? "bg-accent text-accent-foreground"
        : "text-foreground hover:bg-muted",
    );

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="lg:hidden"
          aria-label="Abrir menú de navegación"
        >
          <Menu aria-hidden="true" className="size-5" />
        </Button>
      </SheetTrigger>
      <SheetContent side="right" className="gap-0">
        <SheetHeader className="border-b border-border">
          <SheetTitle>Menú</SheetTitle>
          <SheetDescription className="sr-only">
            Navegación principal de CalculaCO
          </SheetDescription>
        </SheetHeader>

        <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto p-6">
          <SiteSearch id="mobile-site-search" />

          <nav aria-label="Navegación móvil">
            <ul className="flex flex-col gap-1">
              {siteConfig.navigation.map((item) => (
                <li key={item.href}>
                  <SheetClose asChild>
                    <Link
                      href={item.href}
                      aria-current={
                        isActivePath(pathname, item.href) ? "page" : undefined
                      }
                      className={linkClass(item.href)}
                    >
                      {item.label}
                      <ArrowRight
                        aria-hidden="true"
                        className="size-4 opacity-50"
                      />
                    </Link>
                  </SheetClose>
                </li>
              ))}
            </ul>
          </nav>

          <Separator />

          <section aria-labelledby="mobile-categories-title">
            <h2
              id="mobile-categories-title"
              className="mb-2 px-3 text-caption font-semibold tracking-wide text-muted-foreground uppercase"
            >
              Categorías
            </h2>
            <ul className="flex flex-col gap-1">
              {siteConfig.footerColumns[0]?.links.map((item) => (
                <li key={item.href}>
                  <SheetClose asChild>
                    <Link href={item.href} className={linkClass(item.href)}>
                      {item.label}
                    </Link>
                  </SheetClose>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-border p-6">
          <span className="text-small text-muted-foreground">Tema</span>
          <ThemeToggle />
        </div>
      </SheetContent>
    </Sheet>
  );
}

export { MobileNav };
