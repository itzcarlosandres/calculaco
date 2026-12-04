import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarDays, Clock, UserRound } from "lucide-react";

import { Container } from "@/components/layout/container";
import { Badge } from "@/components/ui/badge";
import {
  breadcrumbList,
  faqPageNode,
} from "@/features/calculators/jsonld";
import { ArticleCalculatorLinks, ArticleReferences } from "@/features/articles/components/article-references";
import { ArticleToc } from "@/features/articles/components/article-toc";
import { RelatedArticles } from "@/features/articles/components/related-articles";
import {
  articleNode,
} from "@/features/articles/jsonld";
import { AdSlotPlaceholder } from "@/features/public/components/ad-slot-placeholder";
import { ContentHtml } from "@/features/public/components/content-html";
import { FaqList } from "@/features/public/components/faq-list";
import { JsonLd } from "@/features/public/components/json-ld";
import { PageBreadcrumbs } from "@/features/public/components/page-breadcrumbs";
import { formatCivilDate } from "@/lib/format";
import { excerptFromHtml } from "@/lib/sanitize";
import { siteConfig } from "@/lib/site";
import {
  absoluteUrl,
  getArticleBySlug,
  listArticleSlugs,
  safeHttpUrl,
} from "@/services/public/content.service";

export const revalidate = 3600;

type ArticlePageProps = { params: Promise<{ slug: string }> };

export async function generateStaticParams() {
  const slugs = await listArticleSlugs();
  return slugs.map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: ArticlePageProps): Promise<Metadata> {
  const { slug } = await params;
  const resolved = await getArticleBySlug(slug);

  if (!resolved) {
    return {
      title: "Artículo no encontrado",
      robots: { index: false, follow: false },
    };
  }

  const article = resolved.article;
  const canonical =
    safeHttpUrl(article.canonicalUrl) ?? absoluteUrl(`/blog/${article.slug}`);
  const description =
    article.seoDescription ??
    article.excerpt ??
    excerptFromHtml(article.contentHtml, 160);
  const pageTitle = article.seoTitle ?? article.title;
  const publishedAt = (article.publishedAt ?? article.updatedAt).toISOString();
  const image = safeHttpUrl(article.ogImage);

  return {
    // `seoTitle` del CMS ya puede incluir la marca; se usa absoluto para no
    // duplicar «· CalculaCO» con la plantilla del layout.
    title: article.seoTitle ? { absolute: article.seoTitle } : article.title,
    description,
    alternates: { canonical },
    openGraph: {
      type: "article",
      locale: "es_CO",
      siteName: siteConfig.name,
      url: canonical,
      title: pageTitle,
      description,
      publishedTime: publishedAt,
      modifiedTime: article.updatedAt.toISOString(),
      authors: [resolved.authorName],
      tags: article.tags.map((tag) => tag.name),
      ...(image ? { images: [image] } : {}),
    },
    twitter: {
      card: "summary_large_image",
      title: pageTitle,
      description,
      ...(image ? { images: [image] } : {}),
    },
  };
}

/**
 * Artículo del blog: contenido sanitizado, tabla de contenido automática,
 * lectura estimada, autor, fecha, etiquetas, artículos relacionados, FAQ y
 * referencias reales del CMS. Sin reseñas ni valoraciones inventadas.
 */
export default async function ArticlePage({ params }: ArticlePageProps) {
  const { slug } = await params;
  const resolved = await getArticleBySlug(slug);

  if (!resolved) notFound();

  const { article, html, toc, faqs, references, related, calculatorLinks } =
    resolved;
  const publishedAt = article.publishedAt ?? article.updatedAt;
  const canonical =
    safeHttpUrl(article.canonicalUrl) ?? absoluteUrl(`/blog/${article.slug}`);
  const description =
    article.seoDescription ??
    article.excerpt ??
    excerptFromHtml(article.contentHtml, 160);

  const breadcrumbs = [
    { name: "Inicio", url: siteConfig.url },
    { name: "Blog", url: `${siteConfig.url}/blog` },
    { name: article.title, url: canonical },
  ];

  const faqNode = faqPageNode(faqs);

  return (
    <>
      <JsonLd
        nodes={[
          breadcrumbList(breadcrumbs),
          articleNode({
            title: article.title,
            description,
            url: canonical,
            datePublished: publishedAt.toISOString(),
            dateModified: article.updatedAt.toISOString(),
            authorName: resolved.authorName,
            section: article.category?.name ?? null,
            keywords: article.tags.map((tag) => tag.name),
            imageUrl: safeHttpUrl(article.ogImage),
          }),
          ...(faqNode ? [faqNode] : []),
        ]}
      />

      <Container className="py-8 sm:py-12">
        <PageBreadcrumbs
          items={[
            { name: "Inicio", href: "/" },
            { name: "Blog", href: "/blog" },
            { name: article.title },
          ]}
        />

        <div className="mt-8 lg:grid lg:grid-cols-[minmax(0,1fr)_16rem] lg:gap-12">
          <article>
            <header>
              <div className="flex flex-wrap items-center gap-2">
                {article.category ? (
                  <Badge variant="secondary">{article.category.name}</Badge>
                ) : null}
                {article.tags.slice(0, 4).map((tag) => (
                  <Badge key={tag.slug} asChild variant="outline">
                    <Link
                      href={`/buscar?q=${encodeURIComponent(tag.name)}`}
                      className="min-h-11 px-2.5 text-caption font-normal"
                    >
                      {tag.name}
                    </Link>
                  </Badge>
                ))}
              </div>

              <h1 className="mt-4 text-h1 text-balance font-bold tracking-tight text-foreground">
                {article.title}
              </h1>

              {article.excerpt ? (
                <p className="mt-3 max-w-prose text-lead text-pretty text-muted-foreground">
                  {article.excerpt}
                </p>
              ) : null}

              <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 border-y border-border py-3 text-small text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <UserRound aria-hidden="true" className="size-4" />
                  Por {resolved.authorName}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CalendarDays aria-hidden="true" className="size-4" />
                  <time dateTime={publishedAt.toISOString()}>
                    {formatCivilDate(publishedAt.toISOString().slice(0, 10))}
                  </time>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Clock aria-hidden="true" className="size-4" />
                  {resolved.readingTimeMinutes} min de lectura
                </span>
              </div>
            </header>

            <div className="mt-6">
              <AdSlotPlaceholder position="after-intro" format="banner" />
            </div>

            <div className="mt-6">
              <ContentHtml html={html} />
            </div>

            <div className="mt-10">
              <AdSlotPlaceholder position="in-article" format="rectangle" />
            </div>

            {faqs.length > 0 ? (
              <section aria-labelledby="preguntas-frecuentes" className="mt-10">
                <h2
                  id="preguntas-frecuentes"
                  className="text-h2 font-semibold text-foreground"
                >
                  Preguntas frecuentes
                </h2>
                <FaqList items={faqs} className="mt-4" />
              </section>
            ) : null}

            <ArticleReferences references={references} />
            <ArticleCalculatorLinks links={calculatorLinks} />

            <RelatedArticles articles={related} />

            <nav className="mt-10 border-t border-border pt-6">
              <Link
                href="/blog"
                className="inline-flex min-h-11 items-center text-small font-medium text-primary underline-offset-4 hover:underline"
              >
                ← Volver al blog
              </Link>
            </nav>
          </article>

          <aside className="mt-10 lg:mt-0">
            <ArticleToc entries={toc} />
          </aside>
        </div>
      </Container>
    </>
  );
}
