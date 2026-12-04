import {
  createRevisionRow,
  createArticleRow,
  findArticleById,
  findArticleRevisions,
  findArticleRevision,
  findArticleSlugOwner,
  findArticlesForAdmin,
  findAuthorOptions,
  findBlogCategoryOptions,
  findCalculatorOptions,
  findScheduledArticlesDue,
  findTagsWithArticleCount,
  findUpcomingScheduledArticles,
  findOrCreateTagIds,
  runInTransaction,
  setArticleCalculators,
  setArticleTags,
  updateArticleRow,
  writeAuditLog,
  type AdminArticleDetail,
  type AdminArticleListRow,
  type AdminArticleRevision,
  type ContentActor,
} from "@/repositories/content-admin.repository";
import {
  excerptFromHtml,
  estimateReadingTime,
  extractToc,
  sanitizeContentHtml,
} from "@/lib/sanitize";
import {
  normalizeSlug,
  slugifyTitle,
  uniqueSlug,
  isValidSlug,
} from "@/features/admin/articles/lib/slug";
import {
  parseFaqsJson,
  parseReferencesJson,
  serializeFaqs,
  serializeReferences,
  type FaqEntry,
  type ReferenceEntry,
} from "@/features/admin/articles/lib/content";
import type { EditableArticleStatus } from "@/features/admin/articles/lib/status";

/**
 * Servicio editorial de artículos.
 *
 * - Sanitiza el HTML antes de guardar (`sanitizeContentHtml`) y deriva extracto,
 *   tiempo de lectura y tabla de contenido cuando faltan.
 * - Cada guardado crea una `ArticleRevision` (versión anterior + 1) y una
 *   entrada de `AuditLog` en la misma transacción.
 * - La publicación fija `publishedAt` y la aprobación; el borrado es lógico
 *   (`deletedAt`) y la purga física queda reservada al flujo de SUPERADMIN.
 * - Los permisos se comprueban en la Server Action, no aquí: este módulo aplica
 *   reglas de negocio (fechas, estados, unicidad) y devuelve mensajes en español.
 */

export type ServiceResult<TData> =
  | { ok: true; data: TData }
  | { ok: false; message: string };

export type ArticleWriteInput = {
  title: string;
  slug: string;
  excerpt: string;
  contentHtml: string;
  categoryId: string | null;
  tagNames: string[];
  featuredMediaId: string | null;
  status: EditableArticleStatus;
  /** Fecha de publicación programada (ya convertida de hora de Bogotá a UTC). */
  scheduledAt: Date | null;
  seoTitle: string;
  seoDescription: string;
  canonicalUrl: string;
  ogImage: string;
  faqs: FaqEntry[];
  references: ReferenceEntry[];
  calculatorIds: string[];
  changeNote: string;
};

export type ArticleListFilters = {
  status?: string;
  categoryId?: string;
  authorId?: string;
  q?: string;
  onlyDeleted?: boolean;
};

export type ArticleListItem = AdminArticleListRow;

export async function listArticles(input: {
  filters: ArticleListFilters;
  page: number;
  pageSize: number;
}): Promise<{ rows: ArticleListItem[]; total: number }> {
  return findArticlesForAdmin({
    filters: {
      status: input.filters.status,
      categoryId: input.filters.categoryId,
      authorId: input.filters.authorId,
      q: input.filters.q,
      onlyDeleted: input.filters.onlyDeleted,
      includeDeleted: input.filters.onlyDeleted,
    },
    page: input.page,
    pageSize: input.pageSize,
  });
}

export async function getArticleForAdmin(
  id: string,
): Promise<AdminArticleDetail | null> {
  return findArticleById(id, { includeDeleted: true });
}

export async function listArticleRevisions(
  articleId: string,
): Promise<AdminArticleRevision[]> {
  return findArticleRevisions(articleId);
}

/** Opciones para el formulario: categorías de blog, etiquetas y calculadoras. */
export async function getArticleFormOptions() {
  const [categories, tags, calculators] = await Promise.all([
    findBlogCategoryOptions(),
    findTagsWithArticleCount(),
    findCalculatorOptions(),
  ]);
  return {
    categories: categories.filter((category) => category.isActive),
    tags: tags.map((tag) => ({
      id: tag.id,
      name: tag.name,
      slug: tag.slug,
      articleCount: tag._count.articles,
    })),
    calculators: calculators.map((calculator) => ({
      id: calculator.id,
      name: calculator.name,
      slug: calculator.slug,
      status: calculator.status,
      categoryName: calculator.category.name,
    })),
  };
}

export type ArticleFormOptions = Awaited<ReturnType<typeof getArticleFormOptions>>;

/** Opciones de los filtros del listado (categorías y autores). */
export async function getArticleListOptions() {
  const [categories, authors] = await Promise.all([
    findBlogCategoryOptions(),
    findAuthorOptions(),
  ]);
  return { categories, authors };
}

export async function listUpcomingScheduledArticles() {
  return findUpcomingScheduledArticles();
}

function textOrNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

function prepareContent(input: ArticleWriteInput): {
  contentHtml: string;
  toc: ReturnType<typeof extractToc>;
  readingTimeMin: number;
} {
  const contentHtml = sanitizeContentHtml(input.contentHtml);
  return {
    contentHtml,
    toc: extractToc(contentHtml),
    readingTimeMin: estimateReadingTime(contentHtml),
  };
}

function contentHasText(html: string): boolean {
  return html.replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").trim().length > 0;
}

/**
 * Valida reglas de negocio comunes a creación y edición.
 * Devuelve el mensaje de error o `null`.
 */
async function validateWrite(
  input: ArticleWriteInput,
  options: { articleId?: string } = {},
): Promise<string | null> {
  const title = input.title.trim();
  if (title.length < 3) {
    return "El título es obligatorio y debe tener al menos 3 caracteres.";
  }

  const slug = normalizeSlug(input.slug || slugifyTitle(title));
  if (!isValidSlug(slug)) {
    return "El slug no es válido: usa minúsculas, números y guiones simples.";
  }

  if (input.status === "SCHEDULED" && !input.scheduledAt) {
    return "Para programar un artículo indica la fecha y hora de publicación.";
  }

  if (input.status === "PUBLISHED" && !contentHasText(input.contentHtml)) {
    return "No se puede publicar un artículo sin contenido.";
  }

  if (input.status === "SCHEDULED" && !contentHasText(input.contentHtml)) {
    return "No se puede programar un artículo sin contenido.";
  }

  const owner = await findArticleSlugOwner(slug, options.articleId);
  if (owner) {
    return owner.deletedAt
      ? `El slug «${slug}» pertenece a un artículo en la papelera. Restáuralo o usa otro slug.`
      : `El slug «${slug}» ya está en uso por otro artículo.`;
  }

  return null;
}

/** Fechas y aprobación derivadas del estado destino. */
function statusFields(
  input: ArticleWriteInput,
  current: AdminArticleDetail | null,
  actor: ContentActor,
  now: Date,
): {
  publishedAt: Date | null;
  scheduledAt: Date | null;
  approvedAt: Date | null;
  approvedById: string | null;
} {
  const previousPublishedAt = current?.publishedAt ?? null;

  switch (input.status) {
    case "PUBLISHED":
      return {
        publishedAt: previousPublishedAt ?? now,
        scheduledAt: null,
        approvedAt: current?.approvedAt ?? now,
        approvedById: current?.approvedById ?? actor.id,
      };
    case "SCHEDULED":
      return {
        publishedAt: null,
        scheduledAt: input.scheduledAt,
        approvedAt: current?.approvedAt ?? now,
        approvedById: current?.approvedById ?? actor.id,
      };
    case "APPROVED":
      return {
        publishedAt: null,
        scheduledAt: null,
        approvedAt: now,
        approvedById: actor.id,
      };
    case "ARCHIVED":
      return {
        publishedAt: previousPublishedAt,
        scheduledAt: null,
        approvedAt: current?.approvedAt ?? null,
        approvedById: current?.approvedById ?? null,
      };
    default:
      return {
        publishedAt: null,
        scheduledAt: null,
        approvedAt: current?.approvedAt ?? null,
        approvedById: current?.approvedById ?? null,
      };
  }
}

async function resolveTags(
  tx: Parameters<typeof findOrCreateTagIds>[0],
  tagNames: readonly string[],
): Promise<string[]> {
  const entries: { name: string; slug: string }[] = [];
  for (const rawName of tagNames) {
    const name = rawName.trim();
    if (!name) continue;
    const slug = uniqueSlug(name, entries.map((entry) => entry.slug));
    if (entries.some((entry) => entry.slug === slug)) continue;
    entries.push({ name, slug });
  }
  return findOrCreateTagIds(tx, entries);
}

export async function createArticle(
  actor: ContentActor,
  input: ArticleWriteInput,
): Promise<ServiceResult<{ id: string; version: number }>> {
  const validationError = await validateWrite(input);
  if (validationError) return { ok: false, message: validationError };

  const now = new Date();
  const prepared = prepareContent(input);
  const slug = normalizeSlug(input.slug || input.title);
  const fields = statusFields(input, null, actor, now);
  const tagIdsInput = input.tagNames;

  try {
    const created = await runInTransaction(async (tx) => {
      const tagIds = await resolveTags(tx, tagIdsInput);
      const article = await createArticleRow(tx, {
        title: input.title.trim(),
        slug,
        excerpt: textOrNull(input.excerpt) ?? excerptFromHtml(prepared.contentHtml, 200),
        contentHtml: prepared.contentHtml,
        status: input.status,
        categoryId: input.categoryId,
        authorId: actor.id,
        featuredMediaId: input.featuredMediaId,
        toc: prepared.toc,
        faqs: serializeFaqs(input.faqs),
        references: serializeReferences(input.references),
        readingTimeMin: prepared.readingTimeMin,
        seoTitle: textOrNull(input.seoTitle),
        seoDescription: textOrNull(input.seoDescription),
        canonicalUrl: textOrNull(input.canonicalUrl),
        ogImage: textOrNull(input.ogImage),
        publishedAt: fields.publishedAt,
        scheduledAt: fields.scheduledAt,
        approvedAt: fields.approvedAt,
        approvedById: fields.approvedById,
        version: 1,
      });

      await setArticleTags(tx, article.id, tagIds);
      await setArticleCalculators(tx, article.id, input.calculatorIds);

      await createRevisionRow(tx, {
        articleId: article.id,
        version: 1,
        title: input.title.trim(),
        excerpt: textOrNull(input.excerpt),
        contentHtml: prepared.contentHtml,
        status: input.status,
        changedBy: actor.id,
        changeNote: input.changeNote.trim() || "Creación del artículo",
      });

      await writeAuditLog(tx, {
        actor,
        action: "article.create",
        resourceType: "Article",
        resourceId: article.id,
        after: {
          title: input.title.trim(),
          slug,
          status: input.status,
          categoryId: input.categoryId,
          tagNames: input.tagNames,
          publishedAt: fields.publishedAt?.toISOString() ?? null,
          scheduledAt: fields.scheduledAt?.toISOString() ?? null,
        },
      });

      return article;
    });

    return { ok: true, data: created };
  } catch (error) {
    return { ok: false, message: uniquenessMessage(error) };
  }
}

export async function updateArticle(
  actor: ContentActor,
  articleId: string,
  input: ArticleWriteInput,
): Promise<ServiceResult<{ id: string; version: number }>> {
  const current = await findArticleById(articleId, { includeDeleted: true });
  if (!current) return { ok: false, message: "El artículo no existe." };
  if (current.deletedAt) {
    return {
      ok: false,
      message: "El artículo está en la papelera. Restáuralo antes de editarlo.",
    };
  }

  const validationError = await validateWrite(input, { articleId });
  if (validationError) return { ok: false, message: validationError };

  const now = new Date();
  const prepared = prepareContent(input);
  const slug = normalizeSlug(input.slug || input.title);
  const fields = statusFields(input, current, actor, now);
  const nextVersion = current.version + 1;
  const tagNames = input.tagNames;

  try {
    const updated = await runInTransaction(async (tx) => {
      const tagIds = await resolveTags(tx, tagNames);
      const article = await updateArticleRow(tx, articleId, {
        title: input.title.trim(),
        slug,
        excerpt: textOrNull(input.excerpt) ?? excerptFromHtml(prepared.contentHtml, 200),
        contentHtml: prepared.contentHtml,
        status: input.status,
        categoryId: input.categoryId,
        featuredMediaId: input.featuredMediaId,
        toc: prepared.toc,
        faqs: serializeFaqs(input.faqs),
        references: serializeReferences(input.references),
        readingTimeMin: prepared.readingTimeMin,
        seoTitle: textOrNull(input.seoTitle),
        seoDescription: textOrNull(input.seoDescription),
        canonicalUrl: textOrNull(input.canonicalUrl),
        ogImage: textOrNull(input.ogImage),
        publishedAt: fields.publishedAt,
        scheduledAt: fields.scheduledAt,
        approvedAt: fields.approvedAt,
        approvedById: fields.approvedById,
        version: nextVersion,
      });

      await setArticleTags(tx, articleId, tagIds);
      await setArticleCalculators(tx, articleId, input.calculatorIds);

      await createRevisionRow(tx, {
        articleId,
        version: nextVersion,
        title: input.title.trim(),
        excerpt: textOrNull(input.excerpt),
        contentHtml: prepared.contentHtml,
        status: input.status,
        changedBy: actor.id,
        changeNote: input.changeNote.trim() || "Edición del artículo",
      });

      await writeAuditLog(tx, {
        actor,
        action: "article.update",
        resourceType: "Article",
        resourceId: articleId,
        before: {
          title: current.title,
          slug: current.slug,
          status: current.status,
          version: current.version,
        },
        after: {
          title: input.title.trim(),
          slug,
          status: input.status,
          version: nextVersion,
        },
      });

      return article;
    });

    return { ok: true, data: updated };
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

/**
 * Restaura el contenido de una revisión anterior creando una versión nueva
 * (nunca reescribe el historial).
 */
export async function restoreArticleRevision(
  actor: ContentActor,
  articleId: string,
  revisionId: string,
  note: string,
): Promise<ServiceResult<{ version: number }>> {
  const article = await findArticleById(articleId, { includeDeleted: true });
  if (!article) return { ok: false, message: "El artículo no existe." };
  if (article.deletedAt) {
    return { ok: false, message: "Restaura el artículo desde la papelera primero." };
  }

  const revision = await findArticleRevision(articleId, revisionId);
  if (!revision) return { ok: false, message: "La revisión indicada no existe." };

  const contentHtml = sanitizeContentHtml(revision.contentHtml);
  const nextVersion = article.version + 1;
  const now = new Date();

  const result = await runInTransaction(async (tx) => {
    const updated = await updateArticleRow(tx, articleId, {
      title: revision.title,
      excerpt: revision.excerpt,
      contentHtml,
      toc: extractToc(contentHtml),
      readingTimeMin: estimateReadingTime(contentHtml),
      status: article.status,
      version: nextVersion,
      updatedAt: now,
    });

    await createRevisionRow(tx, {
      articleId,
      version: nextVersion,
      title: revision.title,
      excerpt: revision.excerpt,
      contentHtml,
      status: article.status,
      changedBy: actor.id,
      changeNote: note.trim() || `Restauración de la versión ${revision.version}`,
    });

    await writeAuditLog(tx, {
      actor,
      action: "article.revision.restore",
      resourceType: "Article",
      resourceId: articleId,
      before: { version: article.version },
      after: { version: nextVersion, restoredFrom: revision.version },
    });

    return updated;
  });

  return { ok: true, data: { version: result.version } };
}

export async function moveArticleToTrash(
  actor: ContentActor,
  articleId: string,
): Promise<ServiceResult<{ id: string }>> {
  const article = await findArticleById(articleId, { includeDeleted: true });
  if (!article) return { ok: false, message: "El artículo no existe." };
  if (article.deletedAt) {
    return { ok: false, message: "El artículo ya está en la papelera." };
  }

  await runInTransaction(async (tx) => {
    await updateArticleRow(tx, articleId, {
      deletedAt: new Date(),
      status: "ARCHIVED",
      publishedAt: null,
      scheduledAt: null,
    });
    await writeAuditLog(tx, {
      actor,
      action: "article.trash",
      resourceType: "Article",
      resourceId: articleId,
      before: { status: article.status, slug: article.slug },
      after: { status: "ARCHIVED", deletedAt: new Date().toISOString() },
    });
  });

  return { ok: true, data: { id: articleId } };
}

export async function restoreArticleFromTrash(
  actor: ContentActor,
  articleId: string,
): Promise<ServiceResult<{ id: string }>> {
  const article = await findArticleById(articleId, { includeDeleted: true });
  if (!article) return { ok: false, message: "El artículo no existe." };
  if (!article.deletedAt) {
    return { ok: false, message: "El artículo no está en la papelera." };
  }

  await runInTransaction(async (tx) => {
    await updateArticleRow(tx, articleId, {
      deletedAt: null,
      status: "DRAFT",
      publishedAt: null,
      scheduledAt: null,
    });
    await createRevisionRow(tx, {
      articleId,
      version: article.version + 1,
      title: article.title,
      excerpt: article.excerpt,
      contentHtml: article.contentHtml,
      status: "DRAFT",
      changedBy: actor.id,
      changeNote: "Restauración desde la papelera (queda como borrador)",
    });
    await writeAuditLog(tx, {
      actor,
      action: "article.restore",
      resourceType: "Article",
      resourceId: articleId,
      before: { deletedAt: article.deletedAt?.toISOString() ?? null },
      after: { status: "DRAFT", deletedAt: null },
    });
  });

  return { ok: true, data: { id: articleId } };
}

/**
 * Purga física. Solo se permite sobre artículos que ya están en la papelera y
 * la Server Action exige rol SUPERADMIN antes de llamar aquí.
 */
export async function purgeArticlePermanently(
  actor: ContentActor,
  articleId: string,
): Promise<ServiceResult<{ id: string }>> {
  const article = await findArticleById(articleId, { includeDeleted: true });
  if (!article) return { ok: false, message: "El artículo no existe." };
  if (!article.deletedAt) {
    return {
      ok: false,
      message: "Solo se pueden purgar artículos que estén en la papelera.",
    };
  }

  await runInTransaction(async (tx) => {
    await writeAuditLog(tx, {
      actor,
      action: "article.purge",
      resourceType: "Article",
      resourceId: articleId,
      before: {
        title: article.title,
        slug: article.slug,
        status: article.status,
        version: article.version,
      },
      after: null,
    });
    await tx.article.delete({ where: { id: articleId } });
  });

  return { ok: true, data: { id: articleId } };
}

/**
 * Publica los artículos programados cuya fecha ya venció.
 *
 * Es idempotente: dentro de la transacción se vuelve a comprobar el estado
 * (`SCHEDULED` + fecha vencida), de modo que dos invocaciones simultáneas (panel
 * y worker) no publican dos veces. Devuelve los slugs publicados para que la
 * capa que la invoca pueda invalidar la caché del sitio público.
 */
export async function publishScheduledArticles(
  actor: ContentActor | null,
  now: Date = new Date(),
): Promise<{ published: { id: string; slug: string }[] }> {
  const due = await findScheduledArticlesDue(now);
  const published: { id: string; slug: string }[] = [];

  for (const article of due) {
    const slug = await runInTransaction(async (tx) => {
      const fresh = await tx.article.findFirst({
        where: {
          id: article.id,
          status: "SCHEDULED",
          deletedAt: null,
          scheduledAt: { not: null, lte: now },
        },
        select: {
          id: true,
          slug: true,
          title: true,
          excerpt: true,
          contentHtml: true,
          version: true,
          scheduledAt: true,
        },
      });
      if (!fresh) return null;

      const publishedAt = fresh.scheduledAt ?? now;
      const updated = await tx.article.update({
        where: { id: fresh.id },
        data: {
          status: "PUBLISHED",
          publishedAt,
          scheduledAt: null,
          approvedAt: fresh.scheduledAt ?? now,
          version: fresh.version + 1,
        },
        select: { id: true, slug: true, version: true },
      });

      await tx.articleRevision.create({
        data: {
          articleId: fresh.id,
          version: updated.version,
          title: fresh.title,
          excerpt: fresh.excerpt,
          contentHtml: fresh.contentHtml,
          status: "PUBLISHED",
          changedBy: actor?.id ?? null,
          changeNote: `Publicación automática programada para ${publishedAt.toISOString()}`,
        },
      });

      await writeAuditLog(tx, {
        actor,
        action: "article.publish.scheduled",
        resourceType: "Article",
        resourceId: fresh.id,
        before: { status: "SCHEDULED", scheduledAt: fresh.scheduledAt?.toISOString() ?? null },
        after: {
          status: "PUBLISHED",
          publishedAt: publishedAt.toISOString(),
          version: updated.version,
        },
      });

      return updated.slug;
    });

    if (slug) published.push({ id: article.id, slug });
  }

  return { published };
}

/**
 * Cambia solo el estado editorial (acciones rápidas del listado), conservando el
 * contenido. Reutiliza las mismas reglas de fechas y aprobación que la edición
 * completa y deja revisión + auditoría.
 */
export async function changeArticleStatus(
  actor: ContentActor,
  articleId: string,
  status: EditableArticleStatus,
  scheduledAt: Date | null = null,
): Promise<ServiceResult<{ id: string; status: EditableArticleStatus }>> {
  const article = await findArticleById(articleId, { includeDeleted: true });
  if (!article) return { ok: false, message: "El artículo no existe." };
  if (article.deletedAt) {
    return { ok: false, message: "El artículo está en la papelera." };
  }
  if (status === "SCHEDULED" && !scheduledAt) {
    return {
      ok: false,
      message: "Para programar el artículo indica la fecha y hora de publicación.",
    };
  }
  if (
    (status === "PUBLISHED" || status === "SCHEDULED") &&
    !contentHasText(article.contentHtml)
  ) {
    return {
      ok: false,
      message: "El artículo no tiene contenido: edítalo antes de publicarlo.",
    };
  }

  const now = new Date();
  const fields = statusFields(
    { ...emptyArticleWriteInput(), status, scheduledAt },
    article,
    actor,
    now,
  );
  const nextVersion = article.version + 1;

  await runInTransaction(async (tx) => {
    await updateArticleRow(tx, articleId, {
      status,
      publishedAt: fields.publishedAt,
      scheduledAt: fields.scheduledAt,
      approvedAt: fields.approvedAt,
      approvedById: fields.approvedById,
      version: nextVersion,
    });
    await createRevisionRow(tx, {
      articleId,
      version: nextVersion,
      title: article.title,
      excerpt: article.excerpt,
      contentHtml: article.contentHtml,
      status,
      changedBy: actor.id,
      changeNote: `Cambio de estado a ${status}`,
    });
    await writeAuditLog(tx, {
      actor,
      action: "article.status",
      resourceType: "Article",
      resourceId: articleId,
      before: { status: article.status, publishedAt: article.publishedAt?.toISOString() ?? null },
      after: {
        status,
        publishedAt: fields.publishedAt?.toISOString() ?? null,
        scheduledAt: fields.scheduledAt?.toISOString() ?? null,
      },
    });
  });

  return { ok: true, data: { id: articleId, status } };
}

function emptyArticleWriteInput(): ArticleWriteInput {
  return {
    title: "",
    slug: "",
    excerpt: "",
    contentHtml: "",
    categoryId: null,
    tagNames: [],
    featuredMediaId: null,
    status: "DRAFT",
    scheduledAt: null,
    seoTitle: "",
    seoDescription: "",
    canonicalUrl: "",
    ogImage: "",
    faqs: [],
    references: [],
    calculatorIds: [],
    changeNote: "",
  };
}

/** Re-guarda un borrador con contenido mínimo para la vista previa. */export async function getArticlePreviewData(articleId: string): Promise<{
  article: AdminArticleDetail;
  faqs: FaqEntry[];
  references: ReferenceEntry[];
} | null> {
  const article = await findArticleById(articleId, { includeDeleted: true });
  if (!article) return null;
  return {
    article,
    faqs: parseFaqsJson(article.faqs),
    references: parseReferencesJson(article.references),
  };
}
