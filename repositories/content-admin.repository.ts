import type { Prisma } from "@prisma/client";

import { prisma } from "@/lib/db";

/**
 * Repositorio de contenido editorial.
 *
 * Única capa que consulta Prisma para el CMS (artículos, multimedia, páginas,
 * menús, redirecciones y comentarios). Los servicios deciden las reglas de
 * negocio y reciben/pertenecen transacciones ya abiertas; aquí no hay permisos
 * ni validaciones editoriales.
 */

export type ContentActor = {
  id: string;
  email: string;
  ipHash?: string | null;
  userAgent?: string | null;
};

/** Datos serializables para una entrada de auditoría. */
export type AuditEntryInput = {
  actor: ContentActor | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  before?: unknown;
  after?: unknown;
};

export type Tx = Prisma.TransactionClient;

/** Convierte un objeto a JSON válido para Prisma (descarta `undefined`). */
export function toJsonValue(
  value: unknown,
): Prisma.InputJsonValue | undefined {
  if (value === undefined || value === null) return undefined;
  try {
    return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
  } catch {
    return undefined;
  }
}

/**
 * Escribe una entrada de `AuditLog`. Se invoca SIEMPRE dentro de la misma
 * transacción que la mutación: si la mutación falla, la auditoría no queda.
 */
export async function writeAuditLog(
  client: Tx,
  entry: AuditEntryInput,
): Promise<void> {
  await client.auditLog.create({
    data: {
      actorId: entry.actor?.id ?? null,
      actorEmail: entry.actor?.email ?? null,
      action: entry.action,
      resourceType: entry.resourceType,
      resourceId: entry.resourceId ?? null,
      before: toJsonValue(entry.before),
      after: toJsonValue(entry.after),
      ipHash: entry.actor?.ipHash ?? null,
      userAgent: entry.actor?.userAgent ?? null,
    },
  });
}

/** Ejecuta una función en una transacción interactiva. */
export async function runInTransaction<T>(
  fn: (tx: Tx) => Promise<T>,
): Promise<T> {
  return prisma.$transaction(fn);
}

// ---------------------------------------------------------------------------
// Artículos
// ---------------------------------------------------------------------------

const ARTICLE_CATEGORY_SELECT = {
  id: true,
  slug: true,
  name: true,
} satisfies Prisma.CategorySelect;

const ARTICLE_AUTHOR_SELECT = {
  id: true,
  name: true,
  email: true,
} satisfies Prisma.UserSelect;

const ARTICLE_MEDIA_SELECT = {
  id: true,
  filename: true,
  mimeType: true,
  altText: true,
} satisfies Prisma.MediaSelect;

export const ARTICLE_LIST_INCLUDE = {
  category: { select: ARTICLE_CATEGORY_SELECT },
  author: { select: ARTICLE_AUTHOR_SELECT },
  featuredMedia: { select: ARTICLE_MEDIA_SELECT },
} satisfies Prisma.ArticleInclude;

export type AdminArticleListRow = Prisma.ArticleGetPayload<{
  include: typeof ARTICLE_LIST_INCLUDE;
}>;

export const ARTICLE_DETAIL_INCLUDE = {
  category: { select: ARTICLE_CATEGORY_SELECT },
  author: { select: ARTICLE_AUTHOR_SELECT },
  approvedBy: { select: ARTICLE_AUTHOR_SELECT },
  featuredMedia: { select: ARTICLE_MEDIA_SELECT },
  tags: { include: { tag: { select: { id: true, name: true, slug: true } } } },
  calculatorLinks: {
    orderBy: { order: "asc" },
    include: {
      calculator: { select: { id: true, name: true, slug: true, status: true } },
    },
  },
} satisfies Prisma.ArticleInclude;

export type AdminArticleDetail = Prisma.ArticleGetPayload<{
  include: typeof ARTICLE_DETAIL_INCLUDE;
}>;

export type ArticleWhereFilters = {
  status?: string;
  categoryId?: string;
  authorId?: string;
  q?: string;
  includeDeleted?: boolean;
  onlyDeleted?: boolean;
};

function buildArticleWhere(filters: ArticleWhereFilters): Prisma.ArticleWhereInput {
  const where: Prisma.ArticleWhereInput = {};
  if (filters.onlyDeleted) {
    where.deletedAt = { not: null };
  } else if (!filters.includeDeleted) {
    where.deletedAt = null;
  }
  if (filters.status) where.status = filters.status as Prisma.ArticleWhereInput["status"];
  if (filters.categoryId) where.categoryId = filters.categoryId;
  if (filters.authorId) where.authorId = filters.authorId;
  if (filters.q) {
    where.OR = [
      { title: { contains: filters.q, mode: "insensitive" } },
      { slug: { contains: filters.q, mode: "insensitive" } },
      { excerpt: { contains: filters.q, mode: "insensitive" } },
    ];
  }
  return where;
}

export async function findArticlesForAdmin(input: {
  filters: ArticleWhereFilters;
  page: number;
  pageSize: number;
  orderBy?: Prisma.ArticleOrderByWithRelationInput;
}): Promise<{ rows: AdminArticleListRow[]; total: number }> {
  const where = buildArticleWhere(input.filters);
  const [rows, total] = await Promise.all([
    prisma.article.findMany({
      where,
      include: ARTICLE_LIST_INCLUDE,
      orderBy: input.orderBy ?? [{ updatedAt: "desc" }],
      skip: (input.page - 1) * input.pageSize,
      take: input.pageSize,
    }),
    prisma.article.count({ where }),
  ]);
  return { rows, total };
}

export async function findArticleById(
  id: string,
  options: { includeDeleted?: boolean } = {},
): Promise<AdminArticleDetail | null> {
  const article = await prisma.article.findUnique({
    where: { id },
    include: ARTICLE_DETAIL_INCLUDE,
  });
  if (!article) return null;
  if (!options.includeDeleted && article.deletedAt) return null;
  return article;
}

export async function findArticleSlugOwner(
  slug: string,
  excludeId?: string,
): Promise<{ id: string; slug: string; deletedAt: Date | null } | null> {
  return prisma.article.findUnique({
    where: { slug },
    select: { id: true, slug: true, deletedAt: true },
  }).then((row) => (row && row.id !== excludeId ? row : null));
}

export async function countArticlesByCategory(categoryId: string): Promise<number> {
  return prisma.article.count({ where: { categoryId, deletedAt: null } });
}

export async function countArticlesByAuthor(authorId: string): Promise<number> {
  return prisma.article.count({ where: { authorId, deletedAt: null } });
}

/** Entradas de blog publicadas con programación vencida. */
export async function findScheduledArticlesDue(now: Date) {
  return prisma.article.findMany({
    where: {
      deletedAt: null,
      status: "SCHEDULED",
      scheduledAt: { not: null, lte: now },
    },
    select: {
      id: true,
      slug: true,
      title: true,
      version: true,
      scheduledAt: true,
      publishedAt: true,
      excerpt: true,
      contentHtml: true,
      status: true,
    },
    orderBy: { scheduledAt: "asc" },
  });
}

/** Artículos programados que aún no vencen (para el panel). */
export async function findUpcomingScheduledArticles(limit = 20) {
  return prisma.article.findMany({
    where: {
      deletedAt: null,
      status: "SCHEDULED",
      scheduledAt: { not: null },
    },
    select: {
      id: true,
      slug: true,
      title: true,
      scheduledAt: true,
      author: { select: ARTICLE_AUTHOR_SELECT },
    },
    orderBy: { scheduledAt: "asc" },
    take: limit,
  });
}

export async function createArticleRow(
  tx: Tx,
  data: Prisma.ArticleUncheckedCreateInput,
): Promise<{ id: string; version: number }> {
  return tx.article.create({
    data,
    select: { id: true, version: true },
  });
}

export async function updateArticleRow(
  tx: Tx,
  id: string,
  data: Prisma.ArticleUncheckedUpdateInput,
): Promise<{ id: string; version: number }> {
  return tx.article.update({
    where: { id },
    data,
    select: { id: true, version: true },
  });
}

export async function setArticleTags(
  tx: Tx,
  articleId: string,
  tagIds: readonly string[],
): Promise<void> {
  await tx.articleTag.deleteMany({ where: { articleId } });
  if (tagIds.length === 0) return;
  await tx.articleTag.createMany({
    data: tagIds.map((tagId) => ({ articleId, tagId })),
    skipDuplicates: true,
  });
}

export async function setArticleCalculators(
  tx: Tx,
  articleId: string,
  calculatorIds: readonly string[],
): Promise<void> {
  await tx.articleCalculator.deleteMany({ where: { articleId } });
  if (calculatorIds.length === 0) return;
  await tx.articleCalculator.createMany({
    data: calculatorIds.map((calculatorId, index) => ({
      articleId,
      calculatorId,
      order: index,
    })),
    skipDuplicates: true,
  });
}

/** Crea o reutiliza etiquetas por nombre (la comparación es por slug). */
export async function findOrCreateTagIds(
  tx: Tx,
  entries: readonly { name: string; slug: string }[],
): Promise<string[]> {
  if (entries.length === 0) return [];
  const slugs = entries.map((entry) => entry.slug);
  const existing = await tx.tag.findMany({
    where: { slug: { in: slugs } },
    select: { id: true, slug: true },
  });
  const bySlug = new Map(existing.map((tag) => [tag.slug, tag.id]));
  const created: string[] = [];

  for (const entry of entries) {
    const found = bySlug.get(entry.slug);
    if (found) {
      created.push(found);
      continue;
    }
    const tag = await tx.tag.create({
      data: { name: entry.name, slug: entry.slug },
      select: { id: true },
    });
    bySlug.set(entry.slug, tag.id);
    created.push(tag.id);
  }
  return [...new Set(created)];
}

export async function findTagsWithArticleCount() {
  return prisma.tag.findMany({
    include: { _count: { select: { articles: true } } },
    orderBy: { name: "asc" },
    take: 200,
  });
}

export const ARTICLE_REVISION_SELECT = {
  id: true,
  version: true,
  title: true,
  excerpt: true,
  contentHtml: true,
  status: true,
  changedBy: true,
  changeNote: true,
  createdAt: true,
  author: { select: { id: true, name: true, email: true } },
} satisfies Prisma.ArticleRevisionSelect;

export type AdminArticleRevision = Prisma.ArticleRevisionGetPayload<{
  select: typeof ARTICLE_REVISION_SELECT;
}>;

export async function findArticleRevisions(
  articleId: string,
  limit = 50,
): Promise<AdminArticleRevision[]> {
  return prisma.articleRevision.findMany({
    where: { articleId },
    select: ARTICLE_REVISION_SELECT,
    orderBy: { version: "desc" },
    take: limit,
  });
}

export async function findArticleRevision(
  articleId: string,
  revisionId: string,
) {
  return prisma.articleRevision.findFirst({
    where: { id: revisionId, articleId },
    select: ARTICLE_REVISION_SELECT,
  });
}

export async function createRevisionRow(
  tx: Tx,
  data: Prisma.ArticleRevisionUncheckedCreateInput,
): Promise<void> {
  await tx.articleRevision.create({ data });
}

export async function countArticleRevisions(articleId: string): Promise<number> {
  return prisma.articleRevision.count({ where: { articleId } });
}

// ---------------------------------------------------------------------------
// Opciones de formularios editoriales
// ---------------------------------------------------------------------------

export async function findBlogCategoryOptions() {
  return prisma.category.findMany({
    where: { kind: "BLOG" },
    select: { id: true, name: true, slug: true, isActive: true },
    orderBy: [{ order: "asc" }, { name: "asc" }],
  });
}

export async function findAuthorOptions() {
  return prisma.user.findMany({
    where: { status: "ACTIVE" },
    select: { id: true, name: true, email: true },
    orderBy: { name: "asc" },
  });
}

export async function findCalculatorOptions() {
  return prisma.calculator.findMany({
    where: { deletedAt: null },
    select: {
      id: true,
      name: true,
      slug: true,
      status: true,
      category: { select: { name: true } },
    },
    orderBy: [{ order: "asc" }, { name: "asc" }],
    take: 500,
  });
}

export async function findUserRoles(userId: string): Promise<string[]> {
  const rows = await prisma.userRole.findMany({
    where: { userId },
    select: { role: { select: { key: true } } },
  });
  return rows.map((row) => row.role.key);
}

// ---------------------------------------------------------------------------
// Multimedia
// ---------------------------------------------------------------------------

export const MEDIA_SELECT = {
  id: true,
  filename: true,
  originalName: true,
  mimeType: true,
  sizeBytes: true,
  width: true,
  height: true,
  checksum: true,
  path: true,
  altText: true,
  caption: true,
  credit: true,
  uploadedById: true,
  createdAt: true,
  uploadedBy: { select: { id: true, name: true } },
  _count: { select: { articles: true } },
} satisfies Prisma.MediaSelect;

export type AdminMediaRow = Prisma.MediaGetPayload<{ select: typeof MEDIA_SELECT }>;

export async function findMediaForAdmin(input: {
  q?: string;
  mime?: "image" | "document";
  page: number;
  pageSize: number;
}): Promise<{ rows: AdminMediaRow[]; total: number }> {
  const where: Prisma.MediaWhereInput = {};
  if (input.q) {
    where.OR = [
      { originalName: { contains: input.q, mode: "insensitive" } },
      { altText: { contains: input.q, mode: "insensitive" } },
      { caption: { contains: input.q, mode: "insensitive" } },
    ];
  }
  if (input.mime === "image") where.mimeType = { startsWith: "image/" };
  if (input.mime === "document") where.mimeType = { not: { startsWith: "image/" } };

  const [rows, total] = await Promise.all([
    prisma.media.findMany({
      where,
      select: MEDIA_SELECT,
      orderBy: { createdAt: "desc" },
      skip: (input.page - 1) * input.pageSize,
      take: input.pageSize,
    }),
    prisma.media.count({ where }),
  ]);
  return { rows, total };
}

export async function findMediaById(id: string): Promise<AdminMediaRow | null> {
  return prisma.media.findUnique({ where: { id }, select: MEDIA_SELECT });
}

export async function findMediaByFilename(filename: string) {
  return prisma.media.findUnique({
    where: { filename },
    select: {
      id: true,
      filename: true,
      originalName: true,
      mimeType: true,
      sizeBytes: true,
      checksum: true,
      altText: true,
    },
  });
}

export async function findMediaOptions(limit = 200) {
  return prisma.media.findMany({
    where: { mimeType: { startsWith: "image/" } },
    select: {
      id: true,
      filename: true,
      originalName: true,
      mimeType: true,
      altText: true,
      width: true,
      height: true,
    },
    orderBy: { createdAt: "desc" },
    take: limit,
  });
}

export async function createMediaRow(
  tx: Tx,
  data: Prisma.MediaUncheckedCreateInput,
): Promise<{ id: string }> {
  return tx.media.create({ data, select: { id: true } });
}

export async function updateMediaRow(
  tx: Tx,
  id: string,
  data: Prisma.MediaUncheckedUpdateInput,
): Promise<void> {
  await tx.media.update({ where: { id }, data });
}

export async function deleteMediaRow(tx: Tx, id: string): Promise<void> {
  await tx.media.delete({ where: { id } });
}

/** Cuántos artículos usan un archivo como imagen destacada o dentro del HTML. */
export async function countMediaReferences(
  mediaId: string,
  filename: string,
): Promise<{ featured: number; inContent: number }> {
  const [featured, inContent] = await Promise.all([
    prisma.article.count({ where: { featuredMediaId: mediaId } }),
    prisma.article.count({
      where: {
        OR: [
          { contentHtml: { contains: filename } },
          { ogImage: { contains: filename } },
        ],
      },
    }),
  ]);
  return { featured, inContent };
}

// ---------------------------------------------------------------------------
// Páginas
// ---------------------------------------------------------------------------

export const PAGE_LIST_SELECT = {
  id: true,
  slug: true,
  title: true,
  status: true,
  noindex: true,
  isSystem: true,
  publishedAt: true,
  updatedAt: true,
  deletedAt: true,
  seoTitle: true,
  seoDescription: true,
} satisfies Prisma.PageSelect;

export type AdminPageRow = Prisma.PageGetPayload<{ select: typeof PAGE_LIST_SELECT }>;

export async function findPagesForAdmin(input: {
  q?: string;
  status?: string;
  includeDeleted?: boolean;
  page: number;
  pageSize: number;
}): Promise<{ rows: AdminPageRow[]; total: number }> {
  const where: Prisma.PageWhereInput = {};
  if (!input.includeDeleted) where.deletedAt = null;
  if (input.status) where.status = input.status as Prisma.PageWhereInput["status"];
  if (input.q) {
    where.OR = [
      { title: { contains: input.q, mode: "insensitive" } },
      { slug: { contains: input.q, mode: "insensitive" } },
      { contentHtml: { contains: input.q, mode: "insensitive" } },
    ];
  }
  const [rows, total] = await Promise.all([
    prisma.page.findMany({
      where,
      select: PAGE_LIST_SELECT,
      orderBy: [{ isSystem: "desc" }, { title: "asc" }],
      skip: (input.page - 1) * input.pageSize,
      take: input.pageSize,
    }),
    prisma.page.count({ where }),
  ]);
  return { rows, total };
}

export async function findPageById(id: string) {
  return prisma.page.findUnique({ where: { id } });
}

export async function findPageSlugOwner(
  slug: string,
  excludeId?: string,
): Promise<{ id: string; slug: string; deletedAt: Date | null } | null> {
  const row = await prisma.page.findUnique({
    where: { slug },
    select: { id: true, slug: true, deletedAt: true },
  });
  return row && row.id !== excludeId ? row : null;
}

export async function createPageRow(
  tx: Tx,
  data: Prisma.PageUncheckedCreateInput,
): Promise<{ id: string }> {
  return tx.page.create({ data, select: { id: true } });
}

export async function updatePageRow(
  tx: Tx,
  id: string,
  data: Prisma.PageUncheckedUpdateInput,
): Promise<void> {
  await tx.page.update({ where: { id }, data });
}

// ---------------------------------------------------------------------------
// Menús
// ---------------------------------------------------------------------------

export const MENU_WITH_ITEMS = {
  items: {
    orderBy: [{ order: "asc" }, { id: "asc" }],
    select: {
      id: true,
      parentId: true,
      label: true,
      url: true,
      icon: true,
      order: true,
      isActive: true,
      openInNewTab: true,
    },
  },
} satisfies Prisma.MenuInclude;

export type AdminMenuWithItems = Prisma.MenuGetPayload<{
  include: typeof MENU_WITH_ITEMS;
}>;

export async function findMenusForAdmin(): Promise<AdminMenuWithItems[]> {
  return prisma.menu.findMany({
    include: MENU_WITH_ITEMS,
    orderBy: [{ location: "asc" }, { name: "asc" }],
  });
}

export async function findMenuById(id: string): Promise<AdminMenuWithItems | null> {
  return prisma.menu.findUnique({ where: { id }, include: MENU_WITH_ITEMS });
}

export async function findMenuByKey(
  key: string,
  excludeId?: string,
): Promise<{ id: string; key: string } | null> {
  const row = await prisma.menu.findUnique({
    where: { key },
    select: { id: true, key: true },
  });
  return row && row.id !== excludeId ? row : null;
}

export async function createMenuRow(
  tx: Tx,
  data: Prisma.MenuUncheckedCreateInput,
): Promise<{ id: string }> {
  return tx.menu.create({ data, select: { id: true } });
}

export async function updateMenuRow(
  tx: Tx,
  id: string,
  data: Prisma.MenuUncheckedUpdateInput,
): Promise<void> {
  await tx.menu.update({ where: { id }, data });
}

export async function deleteMenuRow(tx: Tx, id: string): Promise<void> {
  await tx.menu.delete({ where: { id } });
}

export async function findMenuItemById(id: string) {
  return prisma.menuItem.findUnique({ where: { id } });
}

export async function findMenuItemsByMenu(menuId: string) {
  return prisma.menuItem.findMany({
    where: { menuId },
    select: { id: true, parentId: true, order: true },
    orderBy: [{ order: "asc" }, { id: "asc" }],
  });
}

export async function createMenuItemRow(
  tx: Tx,
  data: Prisma.MenuItemUncheckedCreateInput,
): Promise<{ id: string }> {
  return tx.menuItem.create({ data, select: { id: true } });
}

export async function updateMenuItemRow(
  tx: Tx,
  id: string,
  data: Prisma.MenuItemUncheckedUpdateInput,
): Promise<void> {
  await tx.menuItem.update({ where: { id }, data });
}

export async function deleteMenuItemRow(tx: Tx, id: string): Promise<void> {
  await tx.menuItem.delete({ where: { id } });
}

export async function applyMenuItemOrders(
  tx: Tx,
  pairs: readonly { id: string; order: number }[],
): Promise<void> {
  for (const pair of pairs) {
    await tx.menuItem.update({
      where: { id: pair.id },
      data: { order: pair.order },
    });
  }
}

// ---------------------------------------------------------------------------
// Redirecciones
// ---------------------------------------------------------------------------

export const REDIRECT_SELECT = {
  id: true,
  fromPath: true,
  toPath: true,
  type: true,
  isActive: true,
  hits: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.RedirectSelect;

export type AdminRedirectRow = Prisma.RedirectGetPayload<{
  select: typeof REDIRECT_SELECT;
}>;

export async function findRedirectsForAdmin(input: {
  q?: string;
  activeOnly?: boolean;
  page: number;
  pageSize: number;
}): Promise<{ rows: AdminRedirectRow[]; total: number }> {
  const where: Prisma.RedirectWhereInput = {};
  if (input.activeOnly) where.isActive = true;
  if (input.q) {
    where.OR = [
      { fromPath: { contains: input.q, mode: "insensitive" } },
      { toPath: { contains: input.q, mode: "insensitive" } },
    ];
  }
  const [rows, total] = await Promise.all([
    prisma.redirect.findMany({
      where,
      select: REDIRECT_SELECT,
      orderBy: { createdAt: "desc" },
      skip: (input.page - 1) * input.pageSize,
      take: input.pageSize,
    }),
    prisma.redirect.count({ where }),
  ]);
  return { rows, total };
}

export async function findRedirectById(id: string) {
  return prisma.redirect.findUnique({ where: { id }, select: REDIRECT_SELECT });
}

export async function findRedirectByFromPath(
  fromPath: string,
  excludeId?: string,
): Promise<{ id: string; fromPath: string } | null> {
  const row = await prisma.redirect.findUnique({
    where: { fromPath },
    select: { id: true, fromPath: true },
  });
  return row && row.id !== excludeId ? row : null;
}

export async function createRedirectRow(
  tx: Tx,
  data: Prisma.RedirectUncheckedCreateInput,
): Promise<{ id: string }> {
  return tx.redirect.create({ data, select: { id: true } });
}

export async function updateRedirectRow(
  tx: Tx,
  id: string,
  data: Prisma.RedirectUncheckedUpdateInput,
): Promise<void> {
  await tx.redirect.update({ where: { id }, data });
}

export async function deleteRedirectRow(tx: Tx, id: string): Promise<void> {
  await tx.redirect.delete({ where: { id } });
}

export async function countActiveRedirects(): Promise<number> {
  return prisma.redirect.count({ where: { isActive: true } });
}

// ---------------------------------------------------------------------------
// Comentarios y sugerencias
// ---------------------------------------------------------------------------

export const CONTACT_MESSAGE_SELECT = {
  id: true,
  type: true,
  name: true,
  email: true,
  subject: true,
  message: true,
  status: true,
  handledById: true,
  handledAt: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.ContactMessageSelect;

export type AdminContactMessage = Prisma.ContactMessageGetPayload<{
  select: typeof CONTACT_MESSAGE_SELECT;
}>;

export async function findContactMessages(input: {
  q?: string;
  type?: string;
  status?: string;
  page: number;
  pageSize: number;
}): Promise<{ rows: AdminContactMessage[]; total: number }> {
  const where: Prisma.ContactMessageWhereInput = {};
  if (input.type) where.type = input.type as Prisma.ContactMessageWhereInput["type"];
  if (input.status) {
    where.status = input.status as Prisma.ContactMessageWhereInput["status"];
  }
  if (input.q) {
    where.OR = [
      { name: { contains: input.q, mode: "insensitive" } },
      { email: { contains: input.q, mode: "insensitive" } },
      { subject: { contains: input.q, mode: "insensitive" } },
      { message: { contains: input.q, mode: "insensitive" } },
    ];
  }
  const [rows, total] = await Promise.all([
    prisma.contactMessage.findMany({
      where,
      select: CONTACT_MESSAGE_SELECT,
      orderBy: { createdAt: "desc" },
      skip: (input.page - 1) * input.pageSize,
      take: input.pageSize,
    }),
    prisma.contactMessage.count({ where }),
  ]);
  return { rows, total };
}

export async function findContactMessageById(
  id: string,
): Promise<AdminContactMessage | null> {
  return prisma.contactMessage.findUnique({
    where: { id },
    select: CONTACT_MESSAGE_SELECT,
  });
}

export async function updateContactMessageRow(
  tx: Tx,
  id: string,
  data: Prisma.ContactMessageUncheckedUpdateInput,
): Promise<void> {
  await tx.contactMessage.update({ where: { id }, data });
}

export async function countContactMessagesByStatus(): Promise<
  Record<string, number>
> {
  const rows = await prisma.contactMessage.groupBy({
    by: ["status"],
    _count: { _all: true },
  });
  return Object.fromEntries(
    rows.map((row) => [row.status, row._count._all] as const),
  );
}

// ---------------------------------------------------------------------------
// Auditoría (consulta para la UI de detalle)
// ---------------------------------------------------------------------------

export async function findAuditTrailFor(
  resourceType: string,
  resourceId: string,
  limit = 30,
) {
  return prisma.auditLog.findMany({
    where: { resourceType, resourceId },
    select: {
      id: true,
      action: true,
      actorEmail: true,
      after: true,
      createdAt: true,
    },
    orderBy: { createdAt: "desc" },
    take: limit,
  });
}
