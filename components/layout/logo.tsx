import { Calculator } from "lucide-react";

import { siteConfig } from "@/lib/site";
import { cn } from "@/lib/utils";

/**
 * Marca CalculaCO. El nombre se presenta en dos tonos (#0F172A y #2563EB) pero
 * el texto accesible sigue siendo "CalculaCO" (los spans no insertan espacios).
 */
export type LogoProps = {
  className?: string;
  /** Muestra el eslogan bajo el nombre (solo en espacios amplios). */
  showTagline?: boolean;
};

function Logo({ className, showTagline = false }: LogoProps) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <span
        aria-hidden="true"
        className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground shadow-soft"
      >
        <Calculator className="size-5" strokeWidth={2} />
      </span>
      <span className="flex flex-col leading-none">
        <span className="text-[1.0625rem] font-bold tracking-tight text-foreground">
          Calcula<span className="text-primary">CO</span>
        </span>
        {showTagline ? (
          <span className="mt-1 text-caption font-normal text-muted-foreground">
            {siteConfig.tagline}
          </span>
        ) : (
          <span className="sr-only">{siteConfig.tagline}</span>
        )}
      </span>
    </span>
  );
}

export { Logo };
