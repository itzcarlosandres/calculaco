import Link from "next/link";

import { Badge } from "@/components/ui/badge";

/**
 * Atajos de búsqueda con términos reales del catálogo (nombres de calculadoras
 * publicadas). Se usan en la portada y en el estado vacío del buscador.
 */
export function PopularSearches({
  terms,
  label = "Búsquedas populares",
  className,
}: {
  terms: string[];
  label?: string;
  className?: string;
}) {
  if (terms.length === 0) return null;

  return (
    <div className={className}>
      <h2 className="text-caption font-semibold tracking-wide text-muted-foreground uppercase">
        {label}
      </h2>
      <ul className="mt-2 flex flex-wrap gap-2">
        {terms.slice(0, 6).map((term) => (
          <li key={term}>
            <Badge asChild variant="outline" className="hover:bg-muted">
              <Link
                href={`/buscar?q=${encodeURIComponent(term)}`}
                className="min-h-11 px-3 py-2 text-small font-normal"
              >
                {term}
              </Link>
            </Badge>
          </li>
        ))}
      </ul>
    </div>
  );
}
