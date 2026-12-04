import Link from "next/link";
import { ExternalLink } from "lucide-react";

import type { ArticleReference } from "@/services/public/content.service";

/**
 * Referencias del artículo (si el CMS las tiene). Solo se enlazan URLs http(s)
 * validadas; las referencias normativas se muestran como texto.
 */
export function ArticleReferences({
  references,
}: {
  references: ArticleReference[];
}) {
  if (references.length === 0) return null;

  return (
    <section aria-labelledby="referencias" className="mt-10">
      <h2 id="referencias" className="text-h3 font-semibold text-foreground">
        Referencias
      </h2>
      <ol className="mt-4 space-y-2 text-small text-muted-foreground">
        {references.map((reference, index) => (
          <li key={`${reference.label}-${index}`} className="flex gap-2">
            <span aria-hidden="true" className="tabular-nums">
              {index + 1}.
            </span>
            <span>
              {reference.url ? (
                <a
                  href={reference.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="link inline-flex items-center gap-1"
                >
                  {reference.label}
                  <ExternalLink aria-hidden="true" className="size-3.5" />
                  <span className="sr-only">(se abre en una pestaña nueva)</span>
                </a>
              ) : (
                reference.label
              )}
              {reference.normativeRef ? (
                <span className="block text-caption">
                  Referencia: {reference.normativeRef}
                </span>
              ) : null}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Enlaces a las calculadoras relacionadas con el artículo (tabla de unión). */
export function ArticleCalculatorLinks({
  links,
}: {
  links: Array<{ slug: string; name: string; categorySlug: string }>;
}) {
  if (links.length === 0) return null;

  return (
    <section
      aria-labelledby="calculadoras-relacionadas"
      className="mt-10 rounded-xl border border-border bg-card p-5"
    >
      <h2
        id="calculadoras-relacionadas"
        className="text-h4 font-semibold text-foreground"
      >
        Calculadoras mencionadas
      </h2>
      <ul className="mt-3 flex flex-col gap-1">
        {links.map((link) => (
          <li key={link.slug}>
            <Link
              href={`/calculadoras/${link.categorySlug}/${link.slug}`}
              className="inline-flex min-h-11 items-center text-small font-medium text-primary underline-offset-4 hover:underline"
            >
              {link.name}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
