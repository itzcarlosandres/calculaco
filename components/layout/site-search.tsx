"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  FileText,
  LayoutGrid,
  Loader2,
  Newspaper,
  Search,
  type LucideIcon,
} from "lucide-react";

import { Input } from "@/components/ui/input";
import { siteConfig } from "@/lib/site";
import { cn } from "@/lib/utils";

/**
 * Buscador del sitio con autocompletado.
 *
 * - Funciona sin JavaScript: es un formulario GET hacia `/buscar`.
 * - Con JavaScript consulta `/api/search/suggest` (debounce 180 ms) y muestra
 *   sugerencias agrupadas por tipo con navegación completa por teclado
 *   (↑ ↓ Inicio Fin Enter Escape) siguiendo el patrón ARIA `combobox`.
 * - Atajo global `Ctrl/⌘ + K` para enfocar el buscador.
 *
 * La búsqueda del servidor normaliza tildes y sinónimos (ver
 * `lib/search/normalize.ts`), así que «liquidacion» o «aguinaldo» funcionan.
 */

export type SiteSearchProps = {
  className?: string;
  /** Id del campo; debe ser único en la página si hay más de un buscador. */
  id?: string;
  placeholder?: string;
};

type Suggestion = {
  type: "calculadora" | "categoria" | "articulo" | "pagina";
  typeLabel: string;
  label: string;
  description: string;
  href: string;
  icon: string | null;
  categoryName: string | null;
};

const TYPE_ICONS: Record<Suggestion["type"], LucideIcon> = {
  calculadora: Search,
  categoria: LayoutGrid,
  articulo: Newspaper,
  pagina: FileText,
};

const MIN_CHARS = 2;
const DEBOUNCE_MS = 180;

function SiteSearch({
  className,
  id = "site-search",
  placeholder = "Buscar calculadoras, guías…",
}: SiteSearchProps) {
  const router = useRouter();
  const listboxId = `${id}-listbox`;
  const inputRef = React.useRef<HTMLInputElement>(null);
  const wrapperRef = React.useRef<HTMLDivElement>(null);
  const abortRef = React.useRef<AbortController | null>(null);

  const [value, setValue] = React.useState("");
  const [suggestions, setSuggestions] = React.useState<Suggestion[]>([]);
  const [open, setOpen] = React.useState(false);
  const [activeIndex, setActiveIndex] = React.useState(-1);
  const [loading, setLoading] = React.useState(false);

  // Atajo Ctrl/⌘+K y cierre al hacer clic fuera.
  React.useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    }
    function onPointerDown(event: MouseEvent) {
      if (!wrapperRef.current?.contains(event.target as Node)) {
        setOpen(false);
        setActiveIndex(-1);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("mousedown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("mousedown", onPointerDown);
    };
  }, []);

  // Autocompletado con debounce y cancelación de peticiones anteriores.
  React.useEffect(() => {
    const query = value.trim();
    if (query.length < MIN_CHARS) return;

    const timer = setTimeout(async () => {
      setLoading(true);
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const response = await fetch(
          `/api/search/suggest?q=${encodeURIComponent(query)}`,
          { signal: controller.signal },
        );
        const data = (await response.json()) as { suggestions?: Suggestion[] };
        setSuggestions(data.suggestions ?? []);
        setOpen(true);
        setActiveIndex(-1);
      } catch {
        // Petición cancelada o sin red: el formulario GET sigue funcionando.
      } finally {
        setLoading(false);
      }
    }, DEBOUNCE_MS);

    return () => clearTimeout(timer);
  }, [value]);

  function navigate(href: string) {
    setOpen(false);
    setActiveIndex(-1);
    router.push(href);
  }

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    if (open && activeIndex >= 0) {
      const target = suggestions[activeIndex];
      if (target) {
        event.preventDefault();
        navigate(target.href);
      }
    }
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      setOpen(false);
      setActiveIndex(-1);
      return;
    }

    if (event.key === "Enter" && open && activeIndex >= 0) {
      event.preventDefault();
      const target = suggestions[activeIndex];
      if (target) navigate(target.href);
      return;
    }

    if (!open || suggestions.length === 0) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((current) => (current + 1) % suggestions.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((current) =>
        current <= 0 ? suggestions.length - 1 : current - 1,
      );
    } else if (event.key === "Home") {
      event.preventDefault();
      setActiveIndex(0);
    } else if (event.key === "End") {
      event.preventDefault();
      setActiveIndex(suggestions.length - 1);
    }
  }

  const showPanel = open && value.trim().length >= MIN_CHARS;

  return (
    <div ref={wrapperRef} className={cn("relative w-full", className)}>
      <form
        action={siteConfig.headerActions.search.href}
        method="get"
        role="search"
        onSubmit={onSubmit}
        className="relative flex w-full items-center"
      >
        <label htmlFor={id} className="sr-only">
          Buscar calculadoras, guías o artículos
        </label>
        <Input
          ref={inputRef}
          id={id}
          type="search"
          name="q"
          placeholder={placeholder}
          autoComplete="off"
          enterKeyHint="search"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          onFocus={() => {
            if (suggestions.length > 0) setOpen(true);
          }}
          onKeyDown={onKeyDown}
          role="combobox"
          aria-expanded={showPanel}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-describedby={`${id}-hint`}
          aria-activedescendant={
            showPanel && activeIndex >= 0 ? `${id}-opt-${activeIndex}` : undefined
          }
          className="h-11 pr-20 pl-3"
        />
        <span id={`${id}-hint`} className="sr-only">
          Escribe al menos dos letras. Usa flechas para navegar y Enter para abrir.
          Atajo: Control o Comando más K.
        </span>

        <div className="absolute inset-y-0 right-0 flex items-center pr-1">
          {loading && (
            <Loader2
              aria-hidden="true"
              className="mr-1 size-4 animate-spin text-muted-foreground"
            />
          )}
          <button
            type="submit"
            className="inline-flex size-9 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            <Search aria-hidden="true" className="size-4" />
            <span className="sr-only">Buscar</span>
          </button>
        </div>
      </form>

      {showPanel && (
        <div
          id={listboxId}
          role="listbox"
          aria-label="Sugerencias de búsqueda"
          className="absolute top-[calc(100%+0.5rem)] right-0 z-50 w-[26rem] max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-overlay"
        >
          {suggestions.length === 0 && !loading ? (
            <p className="px-4 py-3 text-small text-muted-foreground">
              Sin coincidencias. Pulsa Enter para buscar en todo el sitio.
            </p>
          ) : (
            <ul className="max-h-80 overflow-y-auto py-1">
              {suggestions.map((suggestion, index) => {
                const Icon = TYPE_ICONS[suggestion.type] ?? Search;
                const isActive = index === activeIndex;

                return (
                  <li
                    key={suggestion.href}
                    id={`${id}-opt-${index}`}
                    role="option"
                    aria-selected={isActive}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => navigate(suggestion.href)}
                    className={cn(
                      "mx-1 flex cursor-pointer items-start gap-3 rounded-lg px-3 py-2",
                      isActive ? "bg-muted" : "bg-transparent",
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-md bg-primary/10 text-primary"
                    >
                      <Icon className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-small font-medium text-foreground">
                          {suggestion.label}
                        </span>
                        <span className="shrink-0 rounded-full border border-border px-1.5 text-caption text-muted-foreground">
                          {suggestion.categoryName ?? suggestion.typeLabel}
                        </span>
                      </span>
                      {suggestion.description && (
                        <span className="mt-0.5 line-clamp-1 block text-caption text-muted-foreground">
                          {suggestion.description}
                        </span>
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}

          <button
            type="button"
            onClick={() =>
              navigate(`/buscar?q=${encodeURIComponent(value.trim())}`)
            }
            className="flex w-full items-center gap-2 border-t border-border bg-surface px-4 py-3 text-left text-small font-medium text-primary hover:bg-muted"
          >
            <Search aria-hidden="true" className="size-4" />
            Ver todos los resultados para «{value.trim()}»
          </button>
        </div>
      )}
    </div>
  );
}

export { SiteSearch };
