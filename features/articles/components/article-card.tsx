import Link from "next/link";
import { CalendarDays, Clock } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { formatCivilDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { PublicArticleSummary } from "@/repositories/content.repository";

/**
 * Tarjeta de artículo para listados. Server Component: no envía JavaScript y
 * usa la fecha real de publicación y el tiempo de lectura calculado.
 */
export function ArticleCard({
  article,
  className,
  headingLevel = "h3",
}: {
  article: PublicArticleSummary;
  className?: string;
  headingLevel?: "h2" | "h3";
}) {
  const Heading = headingLevel;
  const href = `/blog/${article.slug}`;

  return (
    <article
      className={cn(
        "group relative flex h-full flex-col rounded-xl border border-border bg-card p-5 shadow-soft transition-colors hover:border-primary/40 focus-within:border-primary/40",
        className,
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        {article.category ? (
          <Badge variant="secondary">{article.category.name}</Badge>
        ) : null}
        {article.tags.slice(0, 2).map((tag) => (
          <Badge key={tag.slug} variant="outline">
            {tag.name}
          </Badge>
        ))}
      </div>

      <Heading className="mt-3 text-h4 leading-snug font-semibold text-foreground">
        <Link
          href={href}
          className="rounded-sm outline-none after:absolute after:inset-0 after:content-[''] focus-visible:ring-2 focus-visible:ring-ring"
        >
          {article.title}
        </Link>
      </Heading>

      {article.excerpt ? (
        <p className="mt-2 line-clamp-3 text-small leading-relaxed text-muted-foreground">
          {article.excerpt}
        </p>
      ) : null}

      <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1 pt-4 text-caption text-muted-foreground">
        {article.publishedAt ? (
          <span className="inline-flex items-center gap-1.5">
            <CalendarDays aria-hidden="true" className="size-3.5" />
            <time dateTime={article.publishedAt.toISOString()}>
              {formatCivilDate(article.publishedAt.toISOString().slice(0, 10))}
            </time>
          </span>
        ) : null}
        <span className="inline-flex items-center gap-1.5">
          <Clock aria-hidden="true" className="size-3.5" />
          Lectura: {Math.max(1, article.readingTimeMin)} min
        </span>
      </div>
    </article>
  );
}
