import { ArticleCard } from "@/features/articles/components/article-card";
import type { PublicArticleSummary } from "@/repositories/content.repository";

/** Artículos relacionados (misma categoría o etiquetas compartidas). */
export function RelatedArticles({
  articles,
}: {
  articles: PublicArticleSummary[];
}) {
  if (articles.length === 0) return null;

  return (
    <section aria-labelledby="relacionados" className="mt-12">
      <h2 id="relacionados" className="text-h2 font-semibold text-foreground">
        Artículos relacionados
      </h2>
      <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {articles.map((article) => (
          <li key={article.slug} className="h-full">
            <ArticleCard article={article} />
          </li>
        ))}
      </ul>
    </section>
  );
}
