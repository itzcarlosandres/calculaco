"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

/**
 * Navegación interna del módulo de IA. `aria-current="page"` marca la sección
 * activa para lectores de pantalla y el foco visible se mantiene en todos los
 * enlaces.
 */

const NAV_ITEMS = [
  { href: "/admin/ia", label: "Resumen" },
  { href: "/admin/ia/configuracion", label: "Configuración" },
  { href: "/admin/ia/estudio", label: "AI Studio" },
  { href: "/admin/ia/masiva", label: "Generación masiva" },
  { href: "/admin/ia/cola", label: "Cola" },
] as const;

export function AiNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="Secciones de IA">
      <ul className="flex flex-wrap gap-1">
        {NAV_ITEMS.map((item) => {
          const isActive =
            item.href === "/admin/ia"
              ? pathname === "/admin/ia"
              : pathname === item.href || pathname.startsWith(`${item.href}/`);

          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "inline-flex h-11 items-center rounded-md px-3 text-small font-medium whitespace-nowrap transition-colors outline-none",
                  "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                  isActive
                    ? "bg-primary text-primary-foreground"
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
