import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { AdminPageHeader } from "@/features/admin/components/page-header";
import { PageActions } from "@/features/admin/pages/components/page-actions";
import { PageForm } from "@/features/admin/pages/components/page-form";
import type { PageFormValues } from "@/features/admin/pages/schemas";
import { pageStatusLabel } from "@/features/admin/format";
import { forbidden, requirePermission } from "@/lib/auth/session";
import { formatInstant } from "@/lib/format";
import { getPageForAdmin } from "@/services/page";

/**
 * `/admin/paginas/[id]` — edición de página.
 *
 * Las páginas del sistema solo permiten editar contenido, SEO, estado y noindex;
 * su slug queda fijado. Si la página está en la papelera se ofrece restaurarla.
 */

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Editar página",
  robots: { index: false, follow: false },
};

export default async function EditPagePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requirePermission("page.manage");
  if (!user) {
    await forbidden("page.manage");
    return null;
  }

  const { id } = await params;
  const page = await getPageForAdmin(id);
  if (!page) notFound();

  const statusInfo = pageStatusLabel(page.status);
  const initialValues: PageFormValues = {
    title: page.title,
    slug: page.slug,
    contentHtml: page.contentHtml,
    status: page.status,
    seoTitle: page.seoTitle ?? "",
    seoDescription: page.seoDescription ?? "",
    noindex: page.noindex,
    changeNote: "",
  };

  return (
    <div className="grid gap-6">
      <AdminPageHeader
        eyebrow="Contenido · Páginas"
        title={page.title}
        description={
          <span className="inline-flex flex-wrap items-center gap-2">
            <span className="text-caption">
              /paginas/{page.slug} · {statusInfo.label} · actualizada{" "}
              {formatInstant(page.updatedAt)}
            </span>
          </span>
        }
        actions={
          <>
            <Button variant="outline" asChild>
              <Link href="/admin/paginas">Volver al listado</Link>
            </Button>
            <PageActions
              pageId={page.id}
              isSystem={page.isSystem}
              inTrash={Boolean(page.deletedAt)}
            />
          </>
        }
      />

      {page.deletedAt ? (
        <Alert variant="warning">
          <AlertTitle>Esta página está en la papelera</AlertTitle>
          <AlertDescription>
            Se eliminó lógicamente el {formatInstant(page.deletedAt)}. Restáurala para
            volver a editarla (se restaura como borrador).
          </AlertDescription>
        </Alert>
      ) : null}

      {page.isSystem ? (
        <Alert variant="info">
          <AlertTitle>Página del sistema</AlertTitle>
          <AlertDescription>
            Su slug forma parte del contrato del sitio (menús y enlaces legales), por
            eso no se puede cambiar ni eliminar. Puedes editar el contenido, el SEO y
            el estado.
          </AlertDescription>
        </Alert>
      ) : null}

      {page.deletedAt ? null : (
        <PageForm
          mode="edit"
          pageId={page.id}
          initialValues={initialValues}
          isSystem={page.isSystem}
        />
      )}
    </div>
  );
}
