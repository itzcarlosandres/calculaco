"use server";

import { revalidatePath } from "next/cache";

import {
  ADMIN_AUDIT_ACTIONS,
  currentAuditContext,
  writeAuditLog,
} from "@/features/admin/lib/audit";
import {
  actionFailure,
  actionSuccess,
  failureFromError,
  validationFailure,
  type AdminActionResult,
} from "@/features/admin/lib/action-result";
import { assertPermission } from "@/lib/auth/session";
import { prisma } from "@/lib/db";

import { isCategorySlugTaken } from "./queries";
import { categoryFormSchema, type CategoryFormValues } from "./schemas";

/** Server Actions de categorías (catálogo y blog). */

function categorySnapshot(row: {
  name: string;
  slug: string;
  description: string | null;
  icon: string | null;
  color: string | null;
  kind: string;
  order: number;
  isActive: boolean;
  seoTitle: string | null;
  seoDescription: string | null;
}): Record<string, unknown> {
  return {
    name: row.name,
    slug: row.slug,
    description: row.description,
    icon: row.icon,
    color: row.color,
    kind: row.kind,
    order: row.order,
    isActive: row.isActive,
    seoTitle: row.seoTitle,
    seoDescription: row.seoDescription,
  };
}

function revalidateCategoryPaths(slug: string, kind: string): void {
  revalidatePath("/");
  revalidatePath("/calculadoras", "layout");
  if (kind === "BLOG") revalidatePath("/blog", "layout");
  revalidatePath(`/calculadoras/${slug}`);
  revalidatePath("/admin/categorias");
}

export async function createCategoryAction(
  values: CategoryFormValues,
): Promise<AdminActionResult<{ id: string }>> {
  try {
    const user = await assertPermission("category.manage");

    const parsed = categoryFormSchema.safeParse(values);
    if (!parsed.success) return validationFailure(parsed.error);
    const data = parsed.data;

    if (await isCategorySlugTaken(data.slug)) {
      return actionFailure("El slug ya está en uso por otra categoría.", {
        slug: ["Elige un slug distinto; debe ser único."],
      });
    }

    const context = await currentAuditContext();

    const created = await prisma.$transaction(async (tx) => {
      const category = await tx.category.create({
        data: {
          name: data.name,
          slug: data.slug,
          description: data.description || null,
          icon: data.icon || null,
          color: data.color || null,
          kind: data.kind,
          order: Number(data.order),
          isActive: data.isActive,
          seoTitle: data.seoTitle || null,
          seoDescription: data.seoDescription || null,
        },
      });

      await writeAuditLog(tx, {
        actor: user,
        action: ADMIN_AUDIT_ACTIONS.categoryCreate,
        resourceType: "Category",
        resourceId: category.id,
        after: categorySnapshot(category),
        context,
      });

      return category;
    });

    revalidateCategoryPaths(data.slug, data.kind);
    return actionSuccess("Categoría creada.", { id: created.id });
  } catch (error) {
    return failureFromError(error, "createCategory");
  }
}

export async function updateCategoryAction(
  categoryId: string,
  values: CategoryFormValues,
): Promise<AdminActionResult<{ id: string }>> {
  try {
    const user = await assertPermission("category.manage");

    if (!categoryId) return actionFailure("La categoría indicada no es válida.");

    const parsed = categoryFormSchema.safeParse(values);
    if (!parsed.success) return validationFailure(parsed.error);
    const data = parsed.data;

    const existing = await prisma.category.findUnique({ where: { id: categoryId } });
    if (!existing) return actionFailure("La categoría no existe.");

    if (await isCategorySlugTaken(data.slug, categoryId)) {
      return actionFailure("El slug ya está en uso por otra categoría.", {
        slug: ["Elige un slug distinto; debe ser único."],
      });
    }

    const context = await currentAuditContext();

    await prisma.$transaction(async (tx) => {
      const updated = await tx.category.update({
        where: { id: categoryId },
        data: {
          name: data.name,
          slug: data.slug,
          description: data.description || null,
          icon: data.icon || null,
          color: data.color || null,
          kind: data.kind,
          order: Number(data.order),
          isActive: data.isActive,
          seoTitle: data.seoTitle || null,
          seoDescription: data.seoDescription || null,
        },
      });

      await writeAuditLog(tx, {
        actor: user,
        action: ADMIN_AUDIT_ACTIONS.categoryUpdate,
        resourceType: "Category",
        resourceId: categoryId,
        before: categorySnapshot(existing),
        after: categorySnapshot(updated),
        context,
      });
    });

    revalidateCategoryPaths(data.slug, data.kind);
    if (existing.slug !== data.slug || existing.kind !== data.kind) {
      revalidateCategoryPaths(existing.slug, existing.kind);
    }

    return actionSuccess("Categoría actualizada.", { id: categoryId });
  } catch (error) {
    return failureFromError(error, "updateCategory");
  }
}

/**
 * Elimina una categoría solo si no tiene contenido asociado.
 *
 * Las categorías con calculadoras o artículos no se borran: se desactivan
 * (`isActive = false`) para no romper relaciones ni URLs públicas. Esta regla se
 * valida en el servidor, no solo en la interfaz.
 */
export async function deleteCategoryAction(
  categoryId: string,
): Promise<AdminActionResult<null>> {
  try {
    const user = await assertPermission("category.manage");

    if (!categoryId) return actionFailure("La categoría indicada no es válida.");

    const category = await prisma.category.findUnique({
      where: { id: categoryId },
      include: { _count: { select: { calculators: true, articles: true } } },
    });

    if (!category) return actionFailure("La categoría no existe.");

    if (category._count.calculators > 0 || category._count.articles > 0) {
      return actionFailure(
        `No se puede eliminar: tiene ${category._count.calculators} calculadora(s) y ${category._count.articles} artículo(s) asociados. Desactívala en su lugar para conservar el contenido.`,
      );
    }

    const context = await currentAuditContext();

    await prisma.$transaction(async (tx) => {
      await tx.category.delete({ where: { id: categoryId } });
      await writeAuditLog(tx, {
        actor: user,
        action: ADMIN_AUDIT_ACTIONS.categoryDelete,
        resourceType: "Category",
        resourceId: categoryId,
        before: categorySnapshot(category),
        after: { deleted: true, slug: category.slug, kind: category.kind },
        metadata: { operation: "delete" },
        context,
      });
    });

    revalidateCategoryPaths(category.slug, category.kind);
    return actionSuccess("Categoría eliminada.");
  } catch (error) {
    return failureFromError(error, "deleteCategory");
  }
}
