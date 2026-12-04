import type { PermissionKey } from "@/lib/permissions";

/**
 * Estados editoriales de un artículo y los permisos que exige cada uno.
 *
 * Módulo puro (sin Prisma ni Next) para poder usarlo tanto en el servidor como
 * en el formulario del editor. Los valores coinciden con el enum
 * `ArticleStatus` del esquema de Prisma.
 */

export const ARTICLE_STATUS_VALUES = [
  "DRAFT",
  "GENERATING",
  "PENDING_REVIEW",
  "APPROVED",
  "SCHEDULED",
  "PUBLISHED",
  "ARCHIVED",
] as const;

export type ArticleStatusValue = (typeof ARTICLE_STATUS_VALUES)[number];

/** Estados que un humano puede fijar a mano desde el panel. */
export const EDITABLE_ARTICLE_STATUSES = [
  "DRAFT",
  "PENDING_REVIEW",
  "APPROVED",
  "SCHEDULED",
  "PUBLISHED",
  "ARCHIVED",
] as const satisfies readonly ArticleStatusValue[];

export type EditableArticleStatus = (typeof EDITABLE_ARTICLE_STATUSES)[number];

/** Estados visibles en el sitio público. */
export const PUBLIC_ARTICLE_STATUSES = ["PUBLISHED"] as const;

/**
 * Permiso adicional (además de `article.update`) que exige guardar un artículo
 * en cada estado. `null` significa que basta con crear/editar.
 *
 * - `PENDING_REVIEW`: el editor envía a revisión (sin permiso extra).
 * - `APPROVED`: exige `article.approve`.
 * - `SCHEDULED` / `PUBLISHED`: exigen `article.publish`.
 */
export function permissionForArticleStatus(
  status: ArticleStatusValue,
): PermissionKey | null {
  switch (status) {
    case "APPROVED":
      return "article.approve";
    case "SCHEDULED":
    case "PUBLISHED":
      return "article.publish";
    default:
      return null;
  }
}

/** `true` si el estado implica contenido visible (o programado para estarlo). */
export function isPublicArticleStatus(status: ArticleStatusValue): boolean {
  return status === "PUBLISHED";
}

/** `true` si el artículo está pendiente de salir por programación. */
export function isScheduledArticle(status: ArticleStatusValue): boolean {
  return status === "SCHEDULED";
}

/**
 * Estados que un usuario concreto puede fijar según sus permisos.
 * La UI usa esta lista para no mostrar opciones que el servidor rechazaría.
 */
export function allowedArticleStatuses(
  permissions: readonly string[],
): EditableArticleStatus[] {
  const result: EditableArticleStatus[] = [];
  for (const status of EDITABLE_ARTICLE_STATUSES) {
    const required = permissionForArticleStatus(status);
    if (!required || permissions.includes(required)) result.push(status);
  }
  return result;
}

/** Etiqueta corta en español para cada estado (la UI usa `features/admin/format`). */
export function articleStatusHint(status: ArticleStatusValue): string {
  switch (status) {
    case "DRAFT":
      return "Solo visible en el panel; no aparece en el sitio público.";
    case "PENDING_REVIEW":
      return "Espera revisión editorial antes de publicarse.";
    case "APPROVED":
      return "Aprobado por un revisor; listo para publicar.";
    case "SCHEDULED":
      return "Se publicará automáticamente cuando llegue la fecha programada.";
    case "PUBLISHED":
      return "Visible en /blog y en el listado del sitio.";
    case "ARCHIVED":
      return "Se conserva el historial, pero deja de mostrarse.";
    default:
      return "Estado generado por la cola de IA; requiere revisión humana.";
  }
}
