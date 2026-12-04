"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { siteConfig } from "@/lib/site";
import { cn } from "@/lib/utils";

function isActivePath(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Navegación principal de escritorio. Es un componente cliente únicamente para
 * marcar el enlace activo con `aria-current="page"` a partir de la ruta actual.
 */
export type PrimaryNavProps = {
  className?: string;
};

function PrimaryNav({ className }: PrimaryNavProps) {
  const pathname = usePathname();

  return (
    <nav aria-label="Navegación principal" className={cn("block", className)}>
      <ul className="flex items-center gap-1">
        {siteConfig.navigation.map((item) => {
          const active = isActivePath(pathname, item.href);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex h-11 items-center rounded-md px-3 text-small font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                  active
                    ? "bg-accent text-accent-foreground"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export { PrimaryNav };
