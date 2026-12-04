import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink, History } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AdminPageHeader } from "@/features/admin/components/page-header";
import { StatusBadge } from "@/features/admin/components/status-badge";
import { ArticleActions } from "@/features/admin/articles/components/article-actions";
import { ArticleForm } from "@/features/admin/articles/components/article-form";
import {
  allowedArticleStatuses,
  type EditableArticleStatus,
} from "@/features/admin/articles/lib/status";
import {
  parseFaqsJson,
  parseReferencesJson,
} from "@/features/admin/articles/lib/content";
import { utcToBogotaLocal } from "@/features/admin/articles/lib/datetime";
import type { ArticleFormValues } from "@/features/admin/articles/schemas";
import { articleStatusLabel } from "@/features/admin/format";
import { forbidden, requirePermission } from "@/lib/auth/session";
import { formatInstant } from "@/lib/format";
import { hasPermission } from "@/lib/permissions";
import {
  getArticleForAdmin,
  getArticleFormOptions,
  listArticleRevisions,
} from "@/services/article";
import { listMediaChoices } from "@/services/media";

/**
 * `/admin/articulos/[id]` — edición de un artículo.
 *
 * Muestra estado, aprobación y programación reales, el formulario completo y el
 * acceso al historial de revisiones. Si el artículo está en la papelera solo se
 * ofrecen las acciones de restauración/purga.
 */

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Editar artículo",
  robots: { index: false, follow: false },
};

const EDITABLE_STATUS_FALLBACK = new Set<EditableArticleStatus>([
  "DRAFT",
  "PENDING_REVIEW",
  "APPROVED",
  "SCHEDULED",
  "PUBLISHED",
  "ARCHIVED",
]);

export default async function EditArticlePage({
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
  const article = await getArticleForAdmin(id);
  if (!article) notFound();

  const permissions = user.permissions;
  const canUpdate = hasPermission(permissions, "article.update");
  const canPublish = hasPermission(permissions, "article.publish");
  const canApprove = hasPermission(permissions, "article.approve");
  const canDelete = hasPermission(permissions, "article.delete");
  const isSuperAdmin = user.roles.includes("SUPERADMIN");

  const [options, mediaOptions, revisions] = await Promise.all([
    getArticleFormOptions(),
    listMediaChoices(100),
    listArticleRevisions(article.id),
  ]);

  const statusInfo = articleStatusLabel(article.status);
  const statusValue: EditableArticleStatus = EDITABLE_STATUS_FALLBACK.has(
    article.status as EditableArticleStatus,
  )
    ? (article.status as EditableArticleStatus)
    : "DRAFT";

  const initialValues: ArticleFormValues = {
    title: article.title,
    slug: article.slug,
    excerpt: article.excerpt ?? "",
    contentHtml: article.contentHtml,
    categoryId: article.category?.id ?? "",
    tagNames: article.tags.map((entry) => entry.tag.name),
    featuredMediaId: article.featuredMedia?.id ?? "",
    status: statusValue,
    scheduledAt: utcToBogotaLocal(article.scheduledAt),
    seoTitle: article.seoTitle ?? "",
    seoDescription: article.seoDescription ?? "",
    canonicalUrl: article.canonicalUrl ?? "",
    ogImage: article.ogImage ?? "",
    faqs: parseFaqsJson(article.faqs),
    references: parseReferencesJson(article.references),
    calculatorIds: article.calculatorLinks.map((link) => link.calculator.id),
    changeNote: "",
  };

  return (
    <div className="grid gap-6">
      <AdminPageHeader
        eyebrow="Contenido · Artículos"
        title={article.title}
        description={
          <span className="inline-flex flex-wrap items-center gap-2">
            <StatusBadge label={statusInfo.label} tone={statusInfo.tone} />
            <span className="text-caption">
              Versión {article.version} · actualizado {formatInstant(article.updatedAt)}
            </span>
            {article.publishedAt ? (
              <span className="text-caption">
                Publicado {formatInstant(article.publishedAt)}
              </span>
            ) : null}
          </span>
        }
        actions={
          <>
            <Button variant="outline" asChild>
              <Link href={`/admin/articulos/${article.id}/revisiones`}>
                <History aria-hidden="true" className="size-4" />
                Revisiones ({revisions.length})
              </Link>
            </Button>
            <Button variant="outline" asChild>
              <Link
                href={`/admin/articulos/${article.id}/preview`}
                target="_blank"
                rel="noopener noreferrer"
              >
                <ExternalLink aria-hidden="true" className="size-4" />
                Vista previa
              </Link>
            </Button>
          </>
        }
      />

      {article.deletedAt ? (
        <>
          <Alert variant="warning">
            <AlertTitle>Este artículo está en la papelera</AlertTitle>
            <AlertDescription>
              Se eliminó lógicamente el {formatInstant(article.deletedAt)}. Restáuralo
              para volver a editarlo (se restaura como borrador).
            </AlertDescription>
          </Alert>
          <ArticleActions
            articleId={article.id}
            status={article.status}
            canUpdate={canUpdate}
            canPublish={canPublish}
            canApprove={canApprove}
            canDelete={canDelete}
            isSuperAdmin={isSuperAdmin}
            inTrash
            previewHref={`/admin/articulos/${article.id}/preview`}
          />
        </>
      ) : canUpdate ? (
        <ArticleForm
          mode="edit"
          articleId={article.id}
          initialValues={initialValues}
          options={{
            categories: options.categories.map((category) => ({
              id: category.id,
              name: category.name,
            })),
            tags: options.tags.map((tag) => ({
              id: tag.id,
              name: tag.name,
              articleCount: tag.articleCount,
            })),
            calculators: options.calculators.map((calculator) => ({
              id: calculator.id,
              name: calculator.name,
              categoryName: calculator.categoryName,
            })),
            media: mediaOptions.map((item) => ({
              id: item.id,
              url: item.url,
              originalName: item.originalName,
              altText: item.altText,
            })),
          }}
          allowedStatuses={allowedArticleStatuses(user.permissions)}
          previewHref={`/admin/articulos/${article.id}/preview`}
          revisionsHref={`/admin/articulos/${article.id}/revisiones`}
        />
      ) : (
        <>
          <Alert variant="info">
            <AlertTitle>Solo lectura</AlertTitle>
            <AlertDescription>
              Tu rol no incluye el permiso «Editar artículos». Puedes consultar el
              contenido y su vista previa, pero no modificarlo.
            </AlertDescription>
          </Alert>
          <Card>
            <CardHeader>
              <CardTitle>{article.title}</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2 text-small text-muted-foreground">
              <p>Slug: /blog/{article.slug}</p>
              <p>Autor: {article.author.name}</p>
              <p>Estado: {statusInfo.label}</p>
              {article.approvedAt ? (
                <p>
                  Aprobado el {formatInstant(article.approvedAt)}
                  {article.approvedBy ? ` por ${article.approvedBy.name}` : ""}
                </p>
              ) : null}
            </CardContent>
          </Card>
        </>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Acciones rápidas</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3">
          {article.deletedAt ? (
            <p className="text-small text-muted-foreground">
              Restaura el artículo desde la papelera para habilitar las acciones
              editoriales.
            </p>
          ) : (
            <>
              <ArticleActions
                articleId={article.id}
                status={article.status}
                canUpdate={canUpdate}
                canPublish={canPublish}
                canApprove={canApprove}
                canDelete={canDelete}
                isSuperAdmin={isSuperAdmin}
                inTrash={false}
                previewHref={`/admin/articulos/${article.id}/preview`}
              />
              {article.tags.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {article.tags.map((entry) => (
                    <Badge key={entry.tag.id} variant="outline">
                      {entry.tag.name}
                    </Badge>
                  ))}
                </div>
              ) : null}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
