import { Search } from "lucide-react";

import { Input } from "@/components/ui/input";
import { siteConfig } from "@/lib/site";
import { cn } from "@/lib/utils";

/**
 * Buscador del sitio: formulario GET nativo hacia `/buscar` (funciona sin
 * JavaScript). El parámetro de consulta es `q`.
 *
 * Es un componente sin estado ni hooks, por lo que puede renderizarse tanto en
 * el header (Server Component) como dentro del menú móvil (Client Component).
 */
export type SiteSearchProps = {
  className?: string;
  /** Id del campo; debe ser único en la página si hay más de un buscador. */
  id?: string;
};

function SiteSearch({ className, id = "site-search" }: SiteSearchProps) {
  return (
    <form
      action={siteConfig.headerActions.search.href}
      method="get"
      role="search"
      className={cn("relative flex w-full items-center", className)}
    >
      <label htmlFor={id} className="sr-only">
        Buscar calculadoras, guías o artículos
      </label>
      <Input
        id={id}
        type="search"
        name="q"
        placeholder="Buscar calculadoras…"
        autoComplete="off"
        enterKeyHint="search"
        className="h-11 pr-12 pl-3"
      />
      <button
        type="submit"
        className="absolute inset-y-0 right-0 inline-flex w-11 items-center justify-center rounded-r-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
      >
        <Search aria-hidden="true" className="size-4" />
        <span className="sr-only">Buscar</span>
      </button>
    </form>
  );
}

export { SiteSearch };
