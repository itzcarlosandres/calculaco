import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { History } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { AdminPageHeader } from "@/features/admin/components/page-header";
import { EmptyState } from "@/features/admin/components/empty-state";
import { StatusBadge } from "@/features/admin/components/status-badge";
import { RevisionRestoreButton } from "@/features/admin/articles/components/revision-restore";
import {
  contentLengthDelta,
  formatLengthDelta,
  summarizeRevisionChanges,
} from "@/features/admin/articles/lib/content";
import { articleStatusLabel } from "@/features/admin/format";
import { forbidden, requirePermission } from "@/lib/auth/session";
import { formatInstant } from "@/lib/format";
import { hasPermission } from "@/lib/permissions";
import { getArticleForAdmin, listArticleRevisions } from "@/services/article";

/**
 * `/admin/articulos/[id]/revisiones` — historial de versiones.
 *
 * Cada guardado crea una revisión. La comparación es simple y honesta: indica
 * qué campos cambiaron y cuánto varió la longitud del contenido, sin diffs
 * línea a línea. La restauración crea una versión nueva (no reescribe el pasado).
 */

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Revisiones del artículo",
  robots: { index: false, follow: false },
};

export default async function ArticleRevisionsPage({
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

  const revisions = await listArticleRevisions(article.id);
  const canUpdate = hasPermission(user.permissions, "article.update");

  const rows = revisions.map((revision, index) => {
    const previous = revisions[index + 1] ?? null;
    const changes = summarizeRevisionChanges(
      previous
        ? {
            title: previous.title,
            excerpt: previous.excerpt,
            contentHtml: previous.contentHtml,
            status: previous.status,
          }
        : null,
      {
        title: revision.title,
        excerpt: revision.excerpt,
        contentHtml: revision.contentHtml,
        status: revision.status,
      },
    );
    const delta = previous
      ? contentLengthDelta(previous.contentHtml, revision.contentHtml)
      : 0;

    return { revision, previous, changes, delta };
  });

  return (
    <div className="grid gap-6">
      <AdminPageHeader
        eyebrow="Contenido · Artículos"
        title={`Historial de «${article.title}»`}
        description="Cada guardado crea una versión con autor, fecha y nota. Restaurar copia el contenido como versión nueva."
        actions={
          <>
            <Button variant="outline" asChild>
              <Link href={`/admin/articulos/${article.id}`}>Volver al editor</Link>
            </Button>
            <Button variant="outline" asChild>
              <Link
                href={`/admin/articulos/${article.id}/preview`}
                target="_blank"
                rel="noopener noreferrer"
              >
                Vista previa
              </Link>
            </Button>
          </>
        }
      />

      {rows.length === 0 ? (
        <EmptyState
          icon={History}
          title="Sin revisiones registradas"
          description="El historial empieza con el primer guardado del artículo."
        />
      ) : (
        <ol className="grid gap-3">
          {rows.map(({ revision, changes, delta }, index) => {
            const statusInfo = articleStatusLabel(revision.status);
            const isCurrent = index === 0;
            return (
              <li key={revision.id}>
                <Card className={isCurrent ? "border-primary/40" : undefined}>
                  <CardContent className="grid gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={isCurrent ? "default" : "outline"}>
                        Versión {revision.version}
                      </Badge>
                      <StatusBadge label={statusInfo.label} tone={statusInfo.tone} />
                      {isCurrent ? (
                        <span className="text-caption font-medium text-primary">
                          Versión actual del artículo
                        </span>
                      ) : null}
                      <span className="ml-auto text-caption text-muted-foreground">
                        {revision.author?.name ?? "Sistema"} ·{" "}
                        {formatInstant(revision.createdAt)}
                      </span>
                    </div>

                    <p className="text-small font-medium text-foreground">
                      {revision.title}
                    </p>

                    {revision.changeNote ? (
                      <p className="text-small text-muted-foreground">
                        Nota: {revision.changeNote}
                      </p>
                    ) : null}

                    <p className="text-caption text-muted-foreground">
                      {changes.length === 0
                        ? "Sin cambios detectados frente a la versión anterior en título, extracto, contenido o estado."
                        : `Cambios frente a la versión anterior: ${changes
                            .map((change) => change.label)
                            .join(", ")} (${formatLengthDelta(delta)}).`}
                    </p>

                    {canUpdate && !article.deletedAt ? (
                      <div className="pt-1">
                        <RevisionRestoreButton
                          articleId={article.id}
                          revisionId={revision.id}
                          revisionVersion={revision.version}
                          isCurrent={isCurrent}
                        />
                      </div>
                    ) : null}
                  </CardContent>
                </Card>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
