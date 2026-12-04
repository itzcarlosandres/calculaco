"use server";

import { revalidatePath } from "next/cache";

import {
  actionFailure,
  actionSuccess,
  failureFromError,
  validationFailure,
  type AdminActionResult,
} from "@/features/admin/lib/action-result";
import {
  pageFormSchema,
  pageIdSchema,
  type PageFormValues,
} from "@/features/admin/pages/schemas";
import { getRequestContext } from "@/lib/auth/request-context";
import { assertPermission } from "@/lib/auth/session";
import type { ContentActor } from "@/repositories/content-admin.repository";
import {
  createPage,
  movePageToTrash,
  restorePageFromTrash,
  updatePage,
} from "@/services/page";

/**
 * Server Actions de páginas administrables.
 *
 * Al guardar se invalida `/paginas/[slug]` y las rutas que consumen páginas del
 * sistema (`/`, footer legal vía layout). Las páginas del sistema no se pueden
 * eliminar: el servicio lo impide y la UI oculta la acción.
 */

async function currentActor(user: {
  id: string;
  email: string;
}): Promise<ContentActor> {
  const context = await getRequestContext();
  return {
    id: user.id,
    email: user.email,
    ipHash: context.ipHash,
    userAgent: context.userAgent,
  };
}

function revalidatePage(slug: string): void {
  revalidatePath("/admin/paginas");
  revalidatePath("/paginas/[slug]", "page");
  revalidatePath(`/paginas/${slug}`);
  revalidatePath("/");
}

export async function createPageAction(
  values: PageFormValues,
): Promise<AdminActionResult<{ id: string }>> {
  try {
    const user = await assertPermission("page.manage");
    const parsed = pageFormSchema.safeParse(values);
    if (!parsed.success) return validationFailure(parsed.error);

    const actor = await currentActor(user);
    const result = await createPage(actor, {
      title: parsed.data.title,
      slug: parsed.data.slug,
      contentHtml: parsed.data.contentHtml,
      status: parsed.data.status,
      seoTitle: parsed.data.seoTitle,
      seoDescription: parsed.data.seoDescription,
      noindex: parsed.data.noindex,
      changeNote: parsed.data.changeNote,
    });
    if (!result.ok) return actionFailure(result.message);

    revalidatePage(parsed.data.slug);
    return actionSuccess("Página creada.", result.data);
  } catch (error) {
    return failureFromError(error, "createPageAction");
  }
}

export async function updatePageAction(
  pageId: string,
  values: PageFormValues,
): Promise<AdminActionResult<{ id: string }>> {
  try {
    const user = await assertPermission("page.manage");
    const idParsed = pageIdSchema.safeParse({ id: pageId });
    if (!idParsed.success) return validationFailure(idParsed.error);

    const parsed = pageFormSchema.safeParse(values);
    if (!parsed.success) return validationFailure(parsed.error);

    const actor = await currentActor(user);
    const result = await updatePage(actor, idParsed.data.id, {
      title: parsed.data.title,
      slug: parsed.data.slug,
      contentHtml: parsed.data.contentHtml,
      status: parsed.data.status,
      seoTitle: parsed.data.seoTitle,
      seoDescription: parsed.data.seoDescription,
      noindex: parsed.data.noindex,
      changeNote: parsed.data.changeNote,
    });
    if (!result.ok) return actionFailure(result.message);

    revalidatePage(parsed.data.slug);
    revalidatePath(`/admin/paginas/${idParsed.data.id}`);
    return actionSuccess("Cambios guardados.", result.data);
  } catch (error) {
    return failureFromError(error, "updatePageAction");
  }
}

export async function trashPageAction(
  pageId: string,
): Promise<AdminActionResult<{ id: string }>> {
  try {
    const user = await assertPermission("page.manage");
    const parsed = pageIdSchema.safeParse({ id: pageId });
    if (!parsed.success) return validationFailure(parsed.error);

    const actor = await currentActor(user);
    const result = await movePageToTrash(actor, parsed.data.id);
    if (!result.ok) return actionFailure(result.message);

    revalidatePath("/admin/paginas");
    revalidatePath("/paginas/[slug]", "page");
    revalidatePath("/");
    return actionSuccess("Página movida a la papelera.", result.data);
  } catch (error) {
    return failureFromError(error, "trashPageAction");
  }
}

export async function restorePageAction(
  pageId: string,
): Promise<AdminActionResult<{ id: string }>> {
  try {
    const user = await assertPermission("page.manage");
    const parsed = pageIdSchema.safeParse({ id: pageId });
    if (!parsed.success) return validationFailure(parsed.error);

    const actor = await currentActor(user);
    const result = await restorePageFromTrash(actor, parsed.data.id);
    if (!result.ok) return actionFailure(result.message);

    revalidatePath("/admin/paginas");
    return actionSuccess("Página restaurada como borrador.", result.data);
  } catch (error) {
    return failureFromError(error, "restorePageAction");
  }
}
