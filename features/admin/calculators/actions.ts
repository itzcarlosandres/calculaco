"use server";

import type { Prisma } from "@prisma/client";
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
import { sanitizeContentHtml } from "@/lib/sanitize";
import { assertPermission } from "@/lib/auth/session";
import { prisma } from "@/lib/db";

import { isCalculatorSlugTaken } from "./queries";
import {
  calculatorServerSchema,
  type CalculatorFormValues,
} from "./schemas";

/**
 * Server Actions de calculadoras.
 *
 * Reglas:
 * - `assertPermission` al inicio (nunca se confía en la UI para el RBAC).
 * - Zod valida el objeto completo, incluido `engineKey` contra el registro.
 * - Cada guardado crea una `CalculatorVersion`, escribe `AuditLog` en la MISMA
 *   transacción y revalida las rutas públicas afectadas.
 */

type CalculatorSnapshotInput = {
  name: string;
  slug: string;
  categoryId: string;
  engineKey: string;
  icon: string;
  shortDescription: string;
  longDescription: string | null;
  status: string;
  featured: boolean;
  order: number;
  seoTitle: string | null;
  seoDescription: string | null;
  contentHtml: string | null;
  adExcluded: boolean;
  relatedIds: string[];
};

function toJson(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

/** Resumen seguro para auditoría: no duplica documentos HTML completos. */
function auditSnapshot(
  row: {
    name: string;
    slug: string;
    categoryId: string;
    engineKey: string;
    icon: string;
    shortDescription: string;
    longDescription: string | null;
    status: string;
    featured: boolean;
    order: number;
    seoTitle: string | null;
    seoDescription: string | null;
    contentHtml: string | null;
    adExcluded: boolean;
  },
  relatedIds: string[],
): Record<string, unknown> {
  return {
    name: row.name,
    slug: row.slug,
    categoryId: row.categoryId,
    engineKey: row.engineKey,
    icon: row.icon,
    shortDescription: row.shortDescription,
    longDescription: row.longDescription,
    status: row.status,
    featured: row.featured,
    order: row.order,
    seoTitle: row.seoTitle,
    seoDescription: row.seoDescription,
    adExcluded: row.adExcluded,
    relatedIds,
    contentHtml:
      row.contentHtml === null
        ? null
        : { length: row.contentHtml.length, preview: row.contentHtml.slice(0, 400) },
  };
}

function snapshotFromValues(
  values: CalculatorFormValues,
  category: { id: string; slug: string },
  relatedIds: string[],
): CalculatorSnapshotInput {
  return {
    name: values.name,
    slug: values.slug,
    categoryId: category.id,
    engineKey: values.engineKey,
    icon: values.icon,
    shortDescription: values.shortDescription,
    longDescription: values.longDescription || null,
    status: values.status,
    featured: values.featured,
    order: Number(values.order),
    seoTitle: values.seoTitle || null,
    seoDescription: values.seoDescription || null,
    contentHtml: values.contentHtml ? sanitizeContentHtml(values.contentHtml) : null,
    adExcluded: values.adExcluded,
    relatedIds,
  };
}

function revalidateCalculatorPaths(input: {
  slug: string;
  categorySlug: string;
}): void {
  revalidatePath("/");
  revalidatePath("/calculadoras");
  revalidatePath(`/calculadoras/${input.categorySlug}`);
  revalidatePath(`/calculadoras/${input.categorySlug}/${input.slug}`);
  revalidatePath("/admin/calculadoras");
}

/** Reglas de publicación: estado publicado/archivado exige su permiso. */
async function assertStatusPermission(status: string): Promise<void> {
  if (status === "PUBLISHED") {
    await assertPermission("calculator.publish");
  } else if (status === "ARCHIVED") {
    await assertPermission("calculator.delete");
  }
}

async function validateCategoryAndRelations(
  categoryId: string,
  relatedIds: string[],
  selfId?: string,
): Promise<
  | { ok: false; message: string; fieldErrors: Record<string, string[]> }
  | {
      ok: true;
      category: { id: string; slug: string };
      relatedIds: string[];
    }
> {
  const category = await prisma.category.findFirst({
    where: { id: categoryId, kind: "CALCULATOR", isActive: true },
    select: { id: true, slug: true },
  });

  if (!category) {
    return {
      ok: false,
      message: "La categoría seleccionada no existe o está inactiva.",
      fieldErrors: { categoryId: ["Selecciona una categoría activa del catálogo."] },
    };
  }

  const uniqueRelated = [...new Set(relatedIds)].filter((id) => id !== selfId);
  if (uniqueRelated.length === 0) {
    return { ok: true, category, relatedIds: [] };
  }

  const existing = await prisma.calculator.findMany({
    where: { id: { in: uniqueRelated }, deletedAt: null },
    select: { id: true },
  });
  const existingIds = new Set(existing.map((row) => row.id));

  if (existingIds.size !== uniqueRelated.length) {
    return {
      ok: false,
      message: "Alguna de las calculadoras relacionadas ya no existe.",
      fieldErrors: { relatedIds: ["Selecciona solo calculadoras existentes."] },
    };
  }

  return { ok: true, category, relatedIds: uniqueRelated };
}

export async function createCalculatorAction(
  values: CalculatorFormValues,
): Promise<AdminActionResult<{ id: string }>> {
  try {
    const user = await assertPermission("calculator.create");

    const parsed = calculatorServerSchema.safeParse(values);
    if (!parsed.success) return validationFailure(parsed.error);
    const data = parsed.data;

    await assertStatusPermission(data.status);

    if (await isCalculatorSlugTaken(data.slug)) {
      return actionFailure("El slug ya está en uso por otra calculadora.", {
        slug: ["Elige un slug distinto; debe ser único."],
      });
    }

    const validated = await validateCategoryAndRelations(data.categoryId, data.relatedIds);
    if (!validated.ok) {
      return actionFailure(validated.message, validated.fieldErrors);
    }

    const snapshot = snapshotFromValues(data, validated.category, validated.relatedIds);
    const context = await currentAuditContext();

    const created = await prisma.$transaction(async (tx) => {
      const calculator = await tx.calculator.create({
        data: {
          name: snapshot.name,
          slug: snapshot.slug,
          categoryId: snapshot.categoryId,
          engineKey: snapshot.engineKey,
          icon: snapshot.icon,
          shortDescription: snapshot.shortDescription,
          longDescription: snapshot.longDescription,
          status: data.status,
          featured: snapshot.featured,
          order: snapshot.order,
          seoTitle: snapshot.seoTitle,
          seoDescription: snapshot.seoDescription,
          contentHtml: snapshot.contentHtml,
          adExcluded: snapshot.adExcluded,
          publishedAt: data.status === "PUBLISHED" ? new Date() : null,
        },
      });

      await tx.calculatorVersion.create({
        data: {
          calculatorId: calculator.id,
          version: 1,
          snapshot: toJson({ ...snapshot, categorySlug: validated.category.slug }),
          changedBy: user.id,
          changeNote: data.changeNote || "Creación desde el panel",
        },
      });

      if (validated.relatedIds.length > 0) {
        await tx.calculatorRelated.createMany({
          data: validated.relatedIds.map((targetId, index) => ({
            sourceId: calculator.id,
            targetId,
            order: index,
          })),
        });
      }

      await writeAuditLog(tx, {
        actor: user,
        action: ADMIN_AUDIT_ACTIONS.calculatorCreate,
        resourceType: "Calculator",
        resourceId: calculator.id,
        after: auditSnapshot(calculator, validated.relatedIds),
        context,
      });

      return calculator;
    });

    revalidateCalculatorPaths({ slug: data.slug, categorySlug: validated.category.slug });

    return actionSuccess("Calculadora creada.", { id: created.id });
  } catch (error) {
    return failureFromError(error, "createCalculator");
  }
}

export async function updateCalculatorAction(
  calculatorId: string,
  values: CalculatorFormValues,
): Promise<AdminActionResult<{ id: string }>> {
  try {
    const user = await assertPermission("calculator.update");

    if (typeof calculatorId !== "string" || calculatorId.length === 0) {
      return actionFailure("La calculadora indicada no es válida.");
    }

    const parsed = calculatorServerSchema.safeParse(values);
    if (!parsed.success) return validationFailure(parsed.error);
    const data = parsed.data;

    const existing = await prisma.calculator.findFirst({
      where: { id: calculatorId, deletedAt: null },
      include: {
        category: { select: { slug: true } },
        relatedFrom: { select: { targetId: true } },
      },
    });

    if (!existing) {
      return actionFailure("La calculadora no existe o fue eliminada.");
    }

    // Conservar el estado actual no exige permiso de publicación; cambiarlo sí.
    if (data.status !== existing.status) {
      await assertStatusPermission(data.status);
    }

    if (await isCalculatorSlugTaken(data.slug, calculatorId)) {
      return actionFailure("El slug ya está en uso por otra calculadora.", {
        slug: ["Elige un slug distinto; debe ser único."],
      });
    }

    const validated = await validateCategoryAndRelations(
      data.categoryId,
      data.relatedIds,
      calculatorId,
    );
    if (!validated.ok) {
      return actionFailure(validated.message, validated.fieldErrors);
    }

    const snapshot = snapshotFromValues(data, validated.category, validated.relatedIds);
    const context = await currentAuditContext();

    await prisma.$transaction(async (tx) => {
      const lastVersion = await tx.calculatorVersion.findFirst({
        where: { calculatorId },
        orderBy: { version: "desc" },
        select: { version: true },
      });
      const nextVersion = (lastVersion?.version ?? 0) + 1;

      const updated = await tx.calculator.update({
        where: { id: calculatorId },
        data: {
          name: snapshot.name,
          slug: snapshot.slug,
          categoryId: snapshot.categoryId,
          engineKey: snapshot.engineKey,
          icon: snapshot.icon,
          shortDescription: snapshot.shortDescription,
          longDescription: snapshot.longDescription,
          status: data.status,
          featured: snapshot.featured,
          order: snapshot.order,
          seoTitle: snapshot.seoTitle,
          seoDescription: snapshot.seoDescription,
          contentHtml: snapshot.contentHtml,
          adExcluded: snapshot.adExcluded,
          publishedAt:
            data.status === "PUBLISHED" && !existing.publishedAt
              ? new Date()
              : existing.publishedAt,
        },
      });

      await tx.calculatorVersion.create({
        data: {
          calculatorId,
          version: nextVersion,
          snapshot: toJson({ ...snapshot, categorySlug: validated.category.slug }),
          changedBy: user.id,
          changeNote: data.changeNote || "Edición desde el panel",
        },
      });

      await tx.calculatorRelated.deleteMany({ where: { sourceId: calculatorId } });
      if (validated.relatedIds.length > 0) {
        await tx.calculatorRelated.createMany({
          data: validated.relatedIds.map((targetId, index) => ({
            sourceId: calculatorId,
            targetId,
            order: index,
          })),
        });
      }

      await writeAuditLog(tx, {
        actor: user,
        action: ADMIN_AUDIT_ACTIONS.calculatorUpdate,
        resourceType: "Calculator",
        resourceId: calculatorId,
        before: auditSnapshot(existing, existing.relatedFrom.map((row) => row.targetId)),
        after: auditSnapshot(updated, validated.relatedIds),
        context,
      });
    });

    revalidateCalculatorPaths({
      slug: data.slug,
      categorySlug: validated.category.slug,
    });
    if (existing.slug !== data.slug || existing.category.slug !== validated.category.slug) {
      revalidateCalculatorPaths({
        slug: existing.slug,
        categorySlug: existing.category.slug,
      });
    }

    return actionSuccess("Calculadora actualizada.", { id: calculatorId });
  } catch (error) {
    return failureFromError(error, "updateCalculator");
  }
}
