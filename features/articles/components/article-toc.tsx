import Link from "next/link";

import type { TocEntry } from "@/lib/sanitize";

/**
 * Tabla de contenido automática del artículo.
 *
 * Los `id` provienen de `withHeadingAnchors` (mismo slug que el texto del
 * encabezado), por lo que los enlaces siempre apuntan a un ancla existente.
 */
export function ArticleToc({ entries }: { entries: TocEntry[] }) {
  if (entries.length < 2) return null;

  return (
    <nav aria-label="En esta página" className="lg:sticky lg:top-24">
      <h2 className="text-caption font-semibold tracking-wide text-muted-foreground uppercase">
        En esta página
      </h2>
      <ol className="mt-3 space-y-1 border-l border-border">
        {entries.map((entry) => (
          <li
            key={entry.id}
            className={entry.level === 3 ? "pl-6" : "pl-3"}
          >
            <Link
              href={`#${entry.id}`}
              className="inline-flex min-h-9 items-center py-1 text-small text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              {entry.text}
            </Link>
          </li>
        ))}
      </ol>
    </nav>
  );
}
