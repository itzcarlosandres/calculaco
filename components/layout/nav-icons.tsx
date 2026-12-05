import {
  BookOpen,
  Briefcase,
  Calculator,
  Home,
  Landmark,
  LayoutGrid,
  Newspaper,
  Receipt,
  Wrench,
  type LucideIcon,
} from "lucide-react";

import { cn } from "@/lib/utils";

/**
 * Iconos de la navegación pública.
 *
 * Se usan imports explícitos (nunca `import * as icons`) para que el bundle no
 * arrastre cientos de iconos. El nombre viaja como clave en `lib/site.ts`.
 */
const NAV_ICONS: Record<string, LucideIcon> = {
  home: Home,
  calculator: Calculator,
  "layout-grid": LayoutGrid,
  newspaper: Newspaper,
  "book-open": BookOpen,
  briefcase: Briefcase,
  landmark: Landmark,
  receipt: Receipt,
  wrench: Wrench,
};

export type SiteNavIconProps = {
  name?: string;
  className?: string;
};

export function SiteNavIcon({ name, className }: SiteNavIconProps) {
  const Icon = (name && NAV_ICONS[name]) || Calculator;
  return <Icon aria-hidden="true" className={cn("size-4 shrink-0", className)} />;
}

/**
 * Contenedor cuadrado del icono: da ritmo visual al menú y permite marcar el
 * estado activo con color de marca sin engordar el texto.
 */
export function SiteNavIconTile({
  name,
  active = false,
  className,
}: SiteNavIconProps & { active?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid size-8 shrink-0 place-items-center rounded-lg border transition-colors",
        active
          ? "border-primary/20 bg-primary/10 text-primary"
          : "border-transparent bg-muted text-muted-foreground group-hover:bg-primary/10 group-hover:text-primary",
        className,
      )}
    >
      <SiteNavIcon name={name} />
    </span>
  );
}
