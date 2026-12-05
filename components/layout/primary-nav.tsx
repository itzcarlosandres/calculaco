"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { SiteNavIcon } from "@/components/layout/nav-icons";
import { siteConfig } from "@/lib/site";
import { cn } from "@/lib/utils";

function isActivePath(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Navegación principal de escritorio.
 *
 * Rediseño 2026-12: barra segmentada tipo «pill» con icono por sección. El icono
 * refuerza el reconocimiento y el estado activo se marca con superficie elevada
 * + icono en color de marca (además de `aria-current="page"`).
 *
 * Es un componente cliente únicamente para conocer la ruta actual.
 */
export type PrimaryNavProps = {
  className?: string;
};

function PrimaryNav({ className }: PrimaryNavProps) {
  const pathname = usePathname();

  return (
    <nav aria-label="Navegación principal" className={cn("block", className)}>
      <ul className="flex items-center gap-0.5 rounded-full border border-border/80 bg-surface/70 p-1 shadow-soft">
        {siteConfig.navigation.map((item) => {
          const active = isActivePath(pathname, item.href);

          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "group relative inline-flex h-11 items-center gap-2 rounded-full px-3 text-small font-medium",
                  "transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none",
                  active
                    ? "bg-card text-foreground shadow-soft ring-1 ring-border-strong/60"
                    : "text-muted-foreground hover:bg-card/80 hover:text-foreground",
                )}
              >
                <SiteNavIcon
                  name={item.icon}
                  className={cn(
                    "transition-colors",
                    active
                      ? "text-primary"
                      : "text-muted-foreground group-hover:text-primary",
                  )}
                />
                <span>{item.label}</span>
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-3 -bottom-px h-0.5 rounded-full bg-primary"
                  />
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export { PrimaryNav };
