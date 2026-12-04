import { Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/**
 * Buscador del sitio público (formulario GET nativo a `/buscar`).
 *
 * No usa JavaScript: el parámetro es `q`. Las sugerencias se ofrecen con un
 * `<datalist>` alimentado con nombres reales de calculadoras y categorías; el
 * navegador muestra el autocompletado nativo y el envío funciona sin JS.
 */
export function SearchForm({
  id = "buscador",
  defaultValue = "",
  suggestions = [],
  className,
  size = "default",
}: {
  id?: string;
  defaultValue?: string;
  suggestions?: string[];
  className?: string;
  size?: "default" | "large";
}) {
  const listId = `${id}-sugerencias`;

  return (
    <form
      action="/buscar"
      method="get"
      role="search"
      className={cn("w-full", className)}
    >
      <label htmlFor={id} className="sr-only">
        Buscar calculadoras, guías o artículos
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            id={id}
            type="search"
            name="q"
            defaultValue={defaultValue}
            placeholder="Ej.: liquidación laboral, IVA, cesantías…"
            autoComplete="off"
            enterKeyHint="search"
            list={suggestions.length > 0 ? listId : undefined}
            className={cn(
              "pl-10",
              size === "large" ? "h-12 text-body sm:h-13" : "h-11",
            )}
          />
        </div>
        <Button
          type="submit"
          size={size === "large" ? "lg" : "default"}
          className={size === "large" ? "sm:px-8" : undefined}
        >
          <Search aria-hidden="true" />
          Buscar
        </Button>
      </div>
      {suggestions.length > 0 ? (
        <datalist id={listId}>
          {suggestions.map((suggestion) => (
            <option key={suggestion} value={suggestion} />
          ))}
        </datalist>
      ) : null}
    </form>
  );
}
