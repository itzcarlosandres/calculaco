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
  articleFormSchema,
  articleIdSchema,
  revisionRestoreSchema,
  type ArticleFormValues,
} from "@/features/admin/articles/schemas";
import { permissionForArticleStatus } from "@/features/admin/articles/lib/status";
import { bogotaLocalToUtc } from "@/features/admin/articles/lib/datetime";
import { getRequestContext } from "@/lib/auth/request-context";
import { assertPermission } from "@/lib/auth/session";
import { hasPermission } from "@/lib/permissions";
import type { ContentActor } from "@/repositories/content-admin.repository";
import {
  changeArticleStatus,
  createArticle,
  moveArticleToTrash,
  publishScheduledArticles,
  purgeArticlePermanently,
  restoreArticleFromTrash,
  restoreArticleRevision,
  updateArticle,
  type ArticleWriteInput,
} from "@/services/article";

/**
 * Server Actions del módulo de artículos.
 *
 * Toda mutación:
 * 1. exige permiso con `assertPermission` (nunca se confía en la UI);
 * 2. valida con Zod el formulario completo;
 * 3. aplica la regla de negocio en el servicio (sanitización, revisión y
 *    auditoría en una transacción);
 * 4. invalida la caché pública solo cuando el cambio afecta al sitio.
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

/** Rutas públicas que dependen de un artículo publicado. */
function revalidateArticlePaths(slug: string): void {
  revalidatePath("/");
  revalidatePath("/blog");
  revalidatePath("/guias");
  revalidatePath("/blog/[slug]", "page");
  revalidatePath(`/blog/${slug}`);
}

function revalidateAdminArticleLists(): void {
  revalidatePath("/admin/articulos");
  revalidatePath("/admin/articulos/papelera");
}

/** Convierte los valores del formulario al contrato del servicio. */
function toWriteInput(values: ArticleFormValues): {
  ok: true;
  input: ArticleWriteInput;
} | { ok: false; message: string } {
  let scheduledAt: Date | null = null;
  if (values.status === "SCHEDULED") {
    scheduledAt = bogotaLocalToUtc(values.scheduledAt);
    if (!scheduledAt) {
      return {
        ok: false,
        message:
          "Indica fecha y hora válidas para programar el artículo (hora de Colombia).",
      };
    }
    if (scheduledAt.getTime() <= Date.now()) {
      return {
        ok: false,
        message:
          "La fecha de programación debe estar en el futuro. Para publicar ahora elige «Publicado».",
      };
    }
  }

  return {
    ok: true,
    input: {
      title: values.title,
      slug: values.slug,
      excerpt: values.excerpt,
      contentHtml: values.contentHtml,
      categoryId: values.categoryId === "" ? null : values.categoryId,
      tagNames: values.tagNames.filter((tag) => tag.trim() !== ""),
      featuredMediaId:
        values.featuredMediaId === "" ? null : values.featuredMediaId,
      status: values.status,
      scheduledAt,
      seoTitle: values.seoTitle,
      seoDescription: values.seoDescription,
      canonicalUrl: values.canonicalUrl,
      ogImage: values.ogImage,
      faqs: values.faqs.filter(
        (faq) => faq.question.trim() !== "" && faq.answer.trim() !== "",
      ),
      references: values.references.filter(
        (reference) => reference.title.trim() !== "",
      ),
      calculatorIds: values.calculatorIds,
      changeNote: values.changeNote,
    },
  };
}

export async function createArticleAction(
  values: ArticleFormValues,
): Promise<AdminActionResult<{ id: string }>> {
  try {
    const user = await assertPermission("article.create");
    const parsed = articleFormSchema.safeParse(values);
    if (!parsed.success) return validationFailure(parsed.error);

    const required = permissionForArticleStatus(parsed.data.status);
    if (required && !hasPermission(user.permissions, required)) {
      return actionFailure(
        "No tienes permiso para guardar el artículo en ese estado. Se guardará como borrador cuando un revisor lo apruebe.",
      );
    }

    const prepared = toWriteInput(parsed.data);
    if (!prepared.ok) return actionFailure(prepared.message);

    const actor = await currentActor(user);
    const result = await createArticle(actor, prepared.input);
    if (!result.ok) return actionFailure(result.message);

    revalidateAdminArticleLists();
    if (parsed.data.status === "PUBLISHED") {
      revalidateArticlePaths(prepared.input.slug);
    }

    return actionSuccess("Artículo creado.", { id: result.data.id });
  } catch (error) {
    return failureFromError(error, "createArticleAction");
  }
}

export async function updateArticleAction(
  articleId: string,
  values: ArticleFormValues,
): Promise<AdminActionResult<{ id: string }>> {
  try {
    const user = await assertPermission("article.update");
    const idParsed = articleIdSchema.safeParse({ id: articleId });
    if (!idParsed.success) return validationFailure(idParsed.error);

    const parsed = articleFormSchema.safeParse(values);
    if (!parsed.success) return validationFailure(parsed.error);

    const required = permissionForArticleStatus(parsed.data.status);
    if (required && !hasPermission(user.permissions, required)) {
      return actionFailure(
        "No tienes permiso para guardar el artículo en ese estado.",
      );
    }

    const prepared = toWriteInput(parsed.data);
    if (!prepared.ok) return actionFailure(prepared.message);

    const actor = await currentActor(user);
    const result = await updateArticle(actor, idParsed.data.id, prepared.input);
    if (!result.ok) return actionFailure(result.message);

    revalidateAdminArticleLists();
    revalidatePath(`/admin/articulos/${idParsed.data.id}`);
    // Se invalida tanto al publicar como al despublicar: el sitio debe reflejar
    // el estado real del artículo en ambos sentidos.
    revalidateArticlePaths(prepared.input.slug);

    return actionSuccess("Cambios guardados.", { id: result.data.id });
  } catch (error) {
    return failureFromError(error, "updateArticleAction");
  }
}

export async function changeArticleStatusAction(input: {
  id: string;
  status: ArticleFormValues["status"];
  scheduledAt?: string;
}): Promise<AdminActionResult<{ id: string }>> {
  try {
    const user = await assertPermission("article.update");
    const idParsed = articleIdSchema.safeParse({ id: input.id });
    if (!idParsed.success) return validationFailure(idParsed.error);

    const required = permissionForArticleStatus(input.status);
    if (required && !hasPermission(user.permissions, required)) {
      return actionFailure(
        required === "article.approve"
          ? "No tienes permiso para aprobar artículos."
          : "No tienes permiso para publicar artículos.",
      );
    }

    let scheduledAt: Date | null = null;
    if (input.status === "SCHEDULED") {
      scheduledAt = bogotaLocalToUtc(input.scheduledAt ?? "");
      if (!scheduledAt || scheduledAt.getTime() <= Date.now()) {
        return actionFailure(
          "Indica una fecha y hora futuras para programar el artículo.",
        );
      }
    }

    const actor = await currentActor(user);
    const result = await changeArticleStatus(
      actor,
      idParsed.data.id,
      input.status,
      scheduledAt,
    );
    if (!result.ok) return actionFailure(result.message);

    revalidateAdminArticleLists();
    revalidatePath("/");
    revalidatePath("/blog");
    revalidatePath("/guias");
    revalidatePath("/blog/[slug]", "page");

    return actionSuccess("Estado actualizado.", { id: result.data.id });
  } catch (error) {
    return failureFromError(error, "changeArticleStatusAction");
  }
}

export async function restoreArticleRevisionAction(input: {
  articleId: string;
  revisionId: string;
  note?: string;
}): Promise<AdminActionResult<{ id: string }>> {
  try {
    const user = await assertPermission("article.update");
    const parsed = revisionRestoreSchema.safeParse(input);
    if (!parsed.success) return validationFailure(parsed.error);

    const actor = await currentActor(user);
    const result = await restoreArticleRevision(
      actor,
      parsed.data.articleId,
      parsed.data.revisionId,
      parsed.data.note,
    );
    if (!result.ok) return actionFailure(result.message);

    revalidateAdminArticleLists();
    revalidatePath(`/admin/articulos/${parsed.data.articleId}`);
    revalidatePath("/");
    revalidatePath("/blog");
    revalidatePath("/guias");
    revalidatePath("/blog/[slug]", "page");

    return actionSuccess(
      `Versión restaurada (nueva versión ${result.data.version}).`,
      { id: parsed.data.articleId },
    );
  } catch (error) {
    return failureFromError(error, "restoreArticleRevisionAction");
  }
}

export async function trashArticleAction(
  articleId: string,
): Promise<AdminActionResult<{ id: string }>> {
  try {
    const user = await assertPermission("article.delete");
    const idParsed = articleIdSchema.safeParse({ id: articleId });
    if (!idParsed.success) return validationFailure(idParsed.error);

    const actor = await currentActor(user);
    const result = await moveArticleToTrash(actor, idParsed.data.id);
    if (!result.ok) return actionFailure(result.message);

    revalidateAdminArticleLists();
    revalidateArticlePaths("");

    return actionSuccess("Artículo movido a la papelera.", { id: result.data.id });
  } catch (error) {
    return failureFromError(error, "trashArticleAction");
  }
}

export async function restoreArticleAction(
  articleId: string,
): Promise<AdminActionResult<{ id: string }>> {
  try {
    const user = await assertPermission("article.delete");
    const idParsed = articleIdSchema.safeParse({ id: articleId });
    if (!idParsed.success) return validationFailure(idParsed.error);

    const actor = await currentActor(user);
    const result = await restoreArticleFromTrash(actor, idParsed.data.id);
    if (!result.ok) return actionFailure(result.message);

    revalidateAdminArticleLists();

    return actionSuccess(
      "Artículo restaurado como borrador. Revísalo antes de publicarlo.",
      { id: result.data.id },
    );
  } catch (error) {
    return failureFromError(error, "restoreArticleAction");
  }
}

/**
 * Purga definitiva: exige `article.delete` y rol SUPERADMIN. No se puede
 * deshacer y elimina también el historial de revisiones.
 */
export async function purgeArticleAction(
  articleId: string,
): Promise<AdminActionResult<{ id: string }>> {
  try {
    const user = await assertPermission("article.delete");
    if (!user.roles.includes("SUPERADMIN")) {
      return actionFailure(
        "Solo un superadministrador puede eliminar un artículo de forma definitiva.",
      );
    }

    const idParsed = articleIdSchema.safeParse({ id: articleId });
    if (!idParsed.success) return validationFailure(idParsed.error);

    const actor = await currentActor(user);
    const result = await purgeArticlePermanently(actor, idParsed.data.id);
    if (!result.ok) return actionFailure(result.message);

    revalidateAdminArticleLists();
    return actionSuccess("Artículo eliminado definitivamente.", {
      id: result.data.id,
    });
  } catch (error) {
    return failureFromError(error, "purgeArticleAction");
  }
}

/**
 * Publica los artículos programados cuya fecha ya venció.
 *
 * Es idempotente: se puede invocar desde el botón del panel o desde el worker
 * (`publishScheduledArticles()` del servicio). Exige `article.publish` y deja
 * auditoría por cada artículo publicado.
 */
export async function publishScheduledArticlesAction(): Promise<
  AdminActionResult<{ published: number }>
> {
  try {
    const user = await assertPermission("article.publish");
    const actor = await currentActor(user);
    const result = await publishScheduledArticles(actor);

    for (const article of result.published) {
      revalidateArticlePaths(article.slug);
    }
    revalidateAdminArticleLists();

    return actionSuccess(
      result.published.length === 0
        ? "No hay artículos programados con la fecha vencida."
        : `Se publicaron ${result.published.length} artículo(s) programado(s).`,
      { published: result.published.length },
    );
  } catch (error) {
    return failureFromError(error, "publishScheduledArticlesAction");
  }
}
