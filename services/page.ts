import {
  createPageRow,
  findPageById,
  findPageSlugOwner,
  findPagesForAdmin,
  runInTransaction,
  toJsonValue,
  updatePageRow,
  writeAuditLog,
  type AdminPageRow,
  type ContentActor,
} from "@/repositories/content-admin.repository";
import { extractToc, sanitizeContentHtml } from "@/lib/sanitize";
import { isValidSlug, normalizeSlug } from "@/features/admin/articles/lib/slug";
import type { ServiceResult } from "@/services/article";

/**
 * Servicio de páginas administrables (institucionales y legales).
 *
 * Reglas:
 * - El borrado es lógico (`deletedAt`).
 * - Las páginas de sistema (`isSystem`) no se pueden eliminar ni cambiar de slug:
 *   el sitio público las referencia (footer legal, menús) y su slug es contrato.
 * - Solo se edita contenido/SEO/estado; nunca `isSystem`.
 */

export type PageWriteInput = {
  title: string;
  slug: string;
  contentHtml: string;
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  seoTitle: string;
  seoDescription: string;
  noindex: boolean;
  changeNote: string;
};

export async function listPages(input: {
  q?: string;
  status?: string;
  includeDeleted?: boolean;
  page: number;
  pageSize: number;
}): Promise<{ rows: AdminPageRow[]; total: number }> {
  return findPagesForAdmin(input);
}

export async function getPageForAdmin(id: string) {
  return findPageById(id);
}

function prepareContent(contentHtml: string): {
  contentHtml: string;
  toc: unknown;
} {
  const sanitized = sanitizeContentHtml(contentHtml);
  return { contentHtml: sanitized, toc: extractToc(sanitized) };
}

function contentHasText(html: string): boolean {
  return html.replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").trim().length > 0;
}

async function validateWrite(
  input: PageWriteInput,
  options: { pageId?: string; isSystem?: boolean } = {},
): Promise<string | null> {
  const title = input.title.trim();
  if (title.length < 2) return "El título es obligatorio.";
  if (title.length > 200) return "El título no puede superar 200 caracteres.";

  const slug = normalizeSlug(input.slug || input.title);
  if (options.isSystem && slug !== input.slug) {
    return "Las páginas del sistema conservan su slug; edita solo el contenido y el SEO.";
  }
  if (!isValidSlug(slug)) {
    return "El slug no es válido: usa minúsculas, números y guiones simples.";
  }

  if (input.status === "PUBLISHED" && !contentHasText(input.contentHtml)) {
    return "No se puede publicar una página sin contenido.";
  }
  if (input.seoTitle.trim().length > 70) {
    return "El título SEO no debería superar 70 caracteres.";
  }
  if (input.seoDescription.trim().length > 200) {
    return "La metadescripción no debería superar 200 caracteres.";
  }

  const owner = await findPageSlugOwner(slug, options.pageId);
  if (owner) {
    return owner.deletedAt
      ? `El slug «${slug}» pertenece a una página en la papelera. Restáurala o usa otro slug.`
      : `El slug «${slug}» ya está en uso por otra página.`;
  }

  return null;
}

export async function createPage(
  actor: ContentActor,
  input: PageWriteInput,
): Promise<ServiceResult<{ id: string }>> {
  const validationError = await validateWrite(input);
  if (validationError) return { ok: false, message: validationError };

  const slug = normalizeSlug(input.slug || input.title);
  const prepared = prepareContent(input.contentHtml);
  const now = new Date();

  try {
    const created = await runInTransaction(async (tx) => {
      const page = await createPageRow(tx, {
        slug,
        title: input.title.trim(),
        contentHtml: prepared.contentHtml,
        contentJson: toJsonValue({ type: "doc", toc: prepared.toc }),
        status: input.status,
        seoTitle: input.seoTitle.trim() || null,
        seoDescription: input.seoDescription.trim() || null,
        noindex: input.noindex,
        publishedAt: input.status === "PUBLISHED" ? now : null,
        updatedById: actor.id,
      });

      await writeAuditLog(tx, {
        actor,
        action: "page.create",
        resourceType: "Page",
        resourceId: page.id,
        after: {
          slug,
          title: input.title.trim(),
          status: input.status,
          noindex: input.noindex,
          note: input.changeNote.trim() || null,
        },
      });

      return page;
    });

    return { ok: true, data: created };
  } catch (error) {
    return { ok: false, message: uniquenessMessage(error) };
  }
}

export async function updatePage(
  actor: ContentActor,
  pageId: string,
  input: PageWriteInput,
): Promise<ServiceResult<{ id: string }>> {
  const current = await findPageById(pageId);
  if (!current) return { ok: false, message: "La página no existe." };
  if (current.deletedAt) {
    return {
      ok: false,
      message: "La página está en la papelera. Restáurala antes de editarla.",
    };
  }

  const validationError = await validateWrite(input, {
    pageId,
    isSystem: current.isSystem,
  });
  if (validationError) return { ok: false, message: validationError };

  const slug = current.isSystem
    ? current.slug
    : normalizeSlug(input.slug || input.title);
  const prepared = prepareContent(input.contentHtml);

  try {
    await runInTransaction(async (tx) => {
      await updatePageRow(tx, pageId, {
        slug,
        title: input.title.trim(),
        contentHtml: prepared.contentHtml,
        contentJson: toJsonValue({ type: "doc", toc: prepared.toc }),
        status: input.status,
        seoTitle: input.seoTitle.trim() || null,
        seoDescription: input.seoDescription.trim() || null,
        noindex: input.noindex,
        publishedAt:
          input.status === "PUBLISHED"
            ? (current.publishedAt ?? new Date())
            : null,
        updatedById: actor.id,
      });

      await writeAuditLog(tx, {
        actor,
        action: "page.update",
        resourceType: "Page",
        resourceId: pageId,
        before: {
          slug: current.slug,
          title: current.title,
          status: current.status,
          noindex: current.noindex,
        },
        after: {
          slug,
          title: input.title.trim(),
          status: input.status,
          noindex: input.noindex,
          note: input.changeNote.trim() || null,
        },
      });
    });

    return { ok: true, data: { id: pageId } };
  } catch (error) {
    return { ok: false, message: uniquenessMessage(error) };
  }
}

function uniquenessMessage(error: unknown): string {
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "P2002"
  ) {
    return "Ese slug ya está en uso. Prueba con otro.";
  }
  throw error;
}

/** Borrado lógico. Las páginas del sistema no se pueden eliminar. */
export async function movePageToTrash(
  actor: ContentActor,
  pageId: string,
): Promise<ServiceResult<{ id: string }>> {
  const current = await findPageById(pageId);
  if (!current) return { ok: false, message: "La página no existe." };
  if (current.isSystem) {
    return {
      ok: false,
      message:
        "Esta es una página del sistema y no se puede eliminar. Puedes editar su contenido o pasarla a borrador.",
    };
  }
  if (current.deletedAt) {
    return { ok: false, message: "La página ya está en la papelera." };
  }

  await runInTransaction(async (tx) => {
    await updatePageRow(tx, pageId, {
      deletedAt: new Date(),
      status: "ARCHIVED",
      publishedAt: null,
      updatedById: actor.id,
    });
    await writeAuditLog(tx, {
      actor,
      action: "page.trash",
      resourceType: "Page",
      resourceId: pageId,
      before: { slug: current.slug, title: current.title, status: current.status },
      after: { status: "ARCHIVED", deletedAt: new Date().toISOString() },
    });
  });

  return { ok: true, data: { id: pageId } };
}

export async function restorePageFromTrash(
  actor: ContentActor,
  pageId: string,
): Promise<ServiceResult<{ id: string }>> {
  const current = await findPageById(pageId);
  if (!current) return { ok: false, message: "La página no existe." };
  if (!current.deletedAt) {
    return { ok: false, message: "La página no está en la papelera." };
  }

  await runInTransaction(async (tx) => {
    await updatePageRow(tx, pageId, {
      deletedAt: null,
      status: "DRAFT",
      publishedAt: null,
      updatedById: actor.id,
    });
    await writeAuditLog(tx, {
      actor,
      action: "page.restore",
      resourceType: "Page",
      resourceId: pageId,
      before: { deletedAt: current.deletedAt?.toISOString() ?? null },
      after: { status: "DRAFT", deletedAt: null },
    });
  });

  return { ok: true, data: { id: pageId } };
}
