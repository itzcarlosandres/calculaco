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
import { SiteNavIcon, SiteNavIconTile } from "@/components/layout/nav-icons";
import { siteConfig } from "@/lib/site";
import { cn } from "@/lib/utils";

function isActivePath(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Menú de navegación móvil (Sheet).
 *
 * Rediseño 2026-12: cada sección es una tarjeta con icono, etiqueta y
 * descripción; las categorías se muestran como mosaico de dos columnas con su
 * icono. El estado activo se marca con superficie y borde de marca.
 */
function MobileNav() {
  const pathname = usePathname();
  const [open, setOpen] = React.useState(false);

  const itemClass = (href: string) =>
    cn(
      "group flex min-h-11 items-start gap-3 rounded-xl border p-3 transition-colors",
      "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card focus-visible:outline-none",
      isActivePath(pathname, href)
        ? "border-primary/30 bg-primary/5"
        : "border-border bg-card hover:border-primary/20 hover:bg-muted/60",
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

        <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto p-5">
          <SiteSearch id="mobile-site-search" />

          <nav aria-label="Navegación móvil">
            <ul className="flex flex-col gap-2">
              {siteConfig.navigation.map((item) => (
                <li key={item.href}>
                  <SheetClose asChild>
                    <Link
                      href={item.href}
                      aria-current={
                        isActivePath(pathname, item.href) ? "page" : undefined
                      }
                      className={itemClass(item.href)}
                    >
                      <SiteNavIconTile
                        name={item.icon}
                        active={isActivePath(pathname, item.href)}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block text-body font-semibold text-foreground">
                          {item.label}
                        </span>
                        {item.description && (
                          <span className="mt-0.5 block text-caption text-muted-foreground">
                            {item.description}
                          </span>
                        )}
                      </span>
                      <ArrowRight
                        aria-hidden="true"
                        className="mt-1 size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary"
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
              className="mb-2 text-caption font-semibold tracking-wide text-muted-foreground uppercase"
            >
              Calculadoras por categoría
            </h2>
            <ul className="grid grid-cols-2 gap-2">
              {siteConfig.menuCategories.map((category) => (
                <li key={category.href}>
                  <SheetClose asChild>
                    <Link
                      href={category.href}
                      aria-current={
                        isActivePath(pathname, category.href) ? "page" : undefined
                      }
                      className={cn(
                        "group flex h-full min-h-11 flex-col gap-2 rounded-xl border p-3 transition-colors",
                        "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card focus-visible:outline-none",
                        isActivePath(pathname, category.href)
                          ? "border-primary/30 bg-primary/5"
                          : "border-border bg-card hover:border-primary/20 hover:bg-muted/60",
                      )}
                    >
                      <span className="inline-flex items-center gap-2">
                        <SiteNavIcon
                          name={category.icon}
                          className="text-primary"
                        />
                        <span className="text-small font-semibold text-foreground">
                          {category.label}
                        </span>
                      </span>
                      {category.description && (
                        <span className="text-caption leading-snug text-muted-foreground">
                          {category.description}
                        </span>
                      )}
                    </Link>
                  </SheetClose>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-border p-5">
          <span className="text-small text-muted-foreground">Tema</span>
          <ThemeToggle />
        </div>
      </SheetContent>
    </Sheet>
  );
}

export { MobileNav };
