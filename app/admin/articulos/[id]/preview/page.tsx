import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { StatusBadge } from "@/features/admin/components/status-badge";
import { AdminPageHeader } from "@/features/admin/components/page-header";
import { articleStatusLabel } from "@/features/admin/format";
import { forbidden, requirePermission } from "@/lib/auth/session";
import { sanitizeContentHtml } from "@/lib/sanitize";
import { formatInstant } from "@/lib/format";
import { getArticlePreviewData } from "@/services/article";

/**
 * `/admin/articulos/[id]/preview` — vista previa editorial.
 *
 * Renderiza el HTML **sanitizado** (no confiable: viene del editor) con la misma
 * maquetación aproximada del sitio público. No es una página pública: el layout
 * del panel envía `X-Robots-Tag: noindex`.
 */

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Vista previa del artículo",
  robots: { index: false, follow: false },
};

/** Estilos tipográficos del contenido (no hay plugin typography instalado). */
const PROSE_CLASS = [
  "text-body leading-relaxed text-foreground",
  "[&_h2]:mt-8 [&_h2]:mb-3 [&_h2]:text-h3 [&_h2]:font-semibold",
  "[&_h3]:mt-6 [&_h3]:mb-2 [&_h3]:text-h4 [&_h3]:font-semibold",
  "[&_p]:my-3 [&_ul]:my-3 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:my-3 [&_ol]:list-decimal [&_ol]:pl-6",
  "[&_li]:my-1 [&_blockquote]:my-4 [&_blockquote]:border-l-4 [&_blockquote]:border-border-strong [&_blockquote]:pl-4 [&_blockquote]:italic",
  "[&_a]:text-primary [&_a]:underline [&_a]:underline-offset-2",
  "[&_img]:my-4 [&_img]:rounded-lg [&_img]:border [&_img]:border-border",
  "[&_strong]:font-semibold",
].join(" ");

export default async function ArticlePreviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requirePermission("article.view");
  if (!user) {
    await forbidden("article.view");
    return null;
  }

  const { id } = await params;
  const data = await getArticlePreviewData(id);
  if (!data) notFound();

  const { article, faqs, references } = data;
  const statusInfo = articleStatusLabel(article.status);
  const html = sanitizeContentHtml(article.contentHtml);

  return (
    <div className="grid gap-6">
      <AdminPageHeader
        eyebrow="Vista previa"
        title={article.title}
        description={
          <span className="inline-flex flex-wrap items-center gap-2">
            <StatusBadge label={statusInfo.label} tone={statusInfo.tone} />
            <span className="text-caption">
              /blog/{article.slug} · versión {article.version}
            </span>
          </span>
        }
        actions={
          <Button variant="outline" asChild>
            <Link href={`/admin/articulos/${article.id}`}>Volver al editor</Link>
          </Button>
        }
      />

      {article.status !== "PUBLISHED" ? (
        <Alert variant="info">
          <AlertTitle>Vista previa de un artículo no publicado</AlertTitle>
          <AlertDescription>
            Nadie más puede ver este contenido. Al publicarlo aparecerá en /blog y
            en los listados del sitio.
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <article className="rounded-xl border border-border bg-card p-6 shadow-soft">
          {article.excerpt ? (
            <p className="mb-6 border-l-4 border-primary/40 pl-4 text-lead text-muted-foreground">
              {article.excerpt}
            </p>
          ) : null}

          {html.trim() === "" ? (
            <p className="text-small text-muted-foreground">
              El artículo todavía no tiene contenido. Usa el editor para redactarlo.
            </p>
          ) : (
            <div className={PROSE_CLASS} dangerouslySetInnerHTML={{ __html: html }} />
          )}

          {faqs.length > 0 ? (
            <section className="mt-10" aria-labelledby="preview-faqs">
              <h2 id="preview-faqs" className="text-h3 font-semibold">
                Preguntas frecuentes
              </h2>
              <dl className="mt-4 grid gap-3">
                {faqs.map((faq) => (
                  <div
                    key={faq.question}
                    className="rounded-md border border-border p-3"
                  >
                    <dt className="text-small font-semibold text-foreground">
                      {faq.question}
                    </dt>
                    <dd className="mt-1 text-small text-muted-foreground">
                      {faq.answer}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ) : null}

          {references.length > 0 ? (
            <section className="mt-10" aria-labelledby="preview-references">
              <h2 id="preview-references" className="text-h3 font-semibold">
                Referencias
              </h2>
              <ol className="mt-3 list-decimal pl-6 text-small text-muted-foreground">
                {references.map((reference) => (
                  <li key={`${reference.title}-${reference.url}`} className="my-1">
                    {reference.url ? (
                      <a
                        href={reference.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-primary underline underline-offset-2"
                      >
                        {reference.title}
                      </a>
                    ) : (
                      reference.title
                    )}
                    {reference.source ? ` — ${reference.source}` : ""}
                  </li>
                ))}
              </ol>
            </section>
          ) : null}
        </article>

        <aside className="grid gap-4 self-start">
          <Card>
            <CardHeader>
              <CardTitle>Metadatos</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2 text-small text-muted-foreground">
              <p>Autor: {article.author.name}</p>
              <p>Creado: {formatInstant(article.createdAt)}</p>
              <p>Actualizado: {formatInstant(article.updatedAt)}</p>
              {article.publishedAt ? (
                <p>Publicado: {formatInstant(article.publishedAt)}</p>
              ) : null}
              {article.approvedAt ? (
                <p>
                  Aprobado: {formatInstant(article.approvedAt)}
                  {article.approvedBy ? ` (${article.approvedBy.name})` : ""}
                </p>
              ) : null}
              <Separator className="my-2" />
              <p>SEO: {article.seoTitle ?? "—"}</p>
              <p>{article.seoDescription ?? "Sin metadescripción."}</p>
            </CardContent>
          </Card>

          {article.tags.length > 0 ? (
            <Card>
              <CardHeader>
                <CardTitle>Etiquetas</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-1.5">
                {article.tags.map((entry) => (
                  <Badge key={entry.tag.id} variant="outline">
                    {entry.tag.name}
                  </Badge>
                ))}
              </CardContent>
            </Card>
          ) : null}

          {article.calculatorLinks.length > 0 ? (
            <Card>
              <CardHeader>
                <CardTitle>Calculadoras relacionadas</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-1 text-small">
                {article.calculatorLinks.map((link) => (
                  <p key={link.calculator.id} className="text-muted-foreground">
                    {link.calculator.name}
                  </p>
                ))}
              </CardContent>
            </Card>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
