"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import { currentAuditContext, writeAuditLog } from "@/features/admin/lib/audit";
import { requireAdminPermission } from "@/features/admin/lib/guard";

/**
 * Acciones del panel de Crecimiento (SEO y publicidad).
 *
 * Cada mutación: permiso en servidor + validación Zod + `AuditLog` en la misma
 * transacción + revalidación de las rutas afectadas. Errores se comunican de
 * vuelta a la página por `searchParams` (sin JS de cliente).
 */

const seoScopeSchema = z.object({
  scope: z
    .string()
    .trim()
    .min(1, "El alcance es obligatorio")
    .max(200)
    .refine((value) => value.startsWith("/"), "El alcance debe iniciar con «/»"),
  title: z.string().trim().max(200).optional(),
  description: z.string().trim().max(320).optional(),
  canonicalUrl: z.string().trim().max(500).optional(),
  ogImage: z.string().trim().max(500).optional(),
  noindex: z.boolean(),
  priority: z.coerce.number().min(0).max(1).optional(),
  changeFrequency: z
    .enum(["always", "hourly", "daily", "weekly", "monthly", "yearly", "never"])
    .optional(),
});

function optional(value: FormDataEntryValue | null): string | undefined {
  const text = typeof value === "string" ? value.trim() : "";
  return text === "" ? undefined : text;
}

function emptyToUndefined(value: string | undefined): string | undefined {
  return value && value.length > 0 ? value : undefined;
}

export async function updateSeoSettingAction(formData: FormData): Promise<void> {
  const user = await requireAdminPermission("seo.manage");

  const parsed = seoScopeSchema.safeParse({
    scope: formData.get("scope"),
    title: optional(formData.get("title")),
    description: optional(formData.get("description")),
    canonicalUrl: optional(formData.get("canonicalUrl")),
    ogImage: optional(formData.get("ogImage")),
    noindex: formData.get("noindex") === "on",
    priority: optional(formData.get("priority")),
    changeFrequency: emptyToUndefined(optional(formData.get("changeFrequency"))),
  });

  if (!parsed.success) {
    redirect("/admin/seo?error=datos_invalidos");
  }

  const data = parsed.data;
  const context = await currentAuditContext();

  try {
    await prisma.$transaction(async (tx) => {
      const before = await tx.sEOSetting.findUnique({ where: { scope: data.scope } });

      await tx.sEOSetting.upsert({
        where: { scope: data.scope },
        create: {
          scope: data.scope,
          title: data.title ?? null,
          description: data.description ?? null,
          canonicalUrl: data.canonicalUrl ?? null,
          ogImage: data.ogImage ?? null,
          noindex: data.noindex,
          priority: data.priority ?? null,
          changeFrequency: data.changeFrequency ?? null,
        },
        update: {
          title: data.title ?? null,
          description: data.description ?? null,
          canonicalUrl: data.canonicalUrl ?? null,
          ogImage: data.ogImage ?? null,
          noindex: data.noindex,
          priority: data.priority ?? null,
          changeFrequency: data.changeFrequency ?? null,
        },
      });

      await writeAuditLog(tx, {
        actor: user,
        action: "admin.seo.update",
        resourceType: "SEOSetting",
        resourceId: data.scope,
        before,
        after: data,
        context,
      });
    });
  } catch (error) {
    logger.error("No se pudo actualizar la configuración SEO", {
      error: error instanceof Error ? error.message : String(error),
    });
    redirect("/admin/seo?error=fallo_guardado");
  }

  revalidatePath(data.scope.startsWith("/") ? data.scope : "/");
  revalidatePath("/admin/seo");
  redirect("/admin/seo?ok=actualizado");
}

const adsConfigSchema = z.object({
  enabled: z.boolean(),
  publisherId: z.string().trim().max(100).optional(),
  adsTxtContent: z.string().trim().max(5000).optional(),
});

export async function updateAdsGlobalConfigAction(formData: FormData): Promise<void> {
  const user = await requireAdminPermission("ads.manage");

  const parsed = adsConfigSchema.safeParse({
    enabled: formData.get("enabled") === "on",
    publisherId: optional(formData.get("publisherId")),
    adsTxtContent: optional(formData.get("adsTxtContent")),
  });

  if (!parsed.success) redirect("/admin/publicidad?error=datos_invalidos");

  const { enabled, publisherId, adsTxtContent } = parsed.data;

  // Salvaguarda: no se permite activar publicidad sin Publisher ID válido.
  if (enabled && !/^ca-pub-\d{10,}$/.test(publisherId ?? "")) {
    redirect("/admin/publicidad?error=publisher_invalido");
  }

  const context = await currentAuditContext();

  try {
    await prisma.$transaction(async (tx) => {
      const before = await tx.siteSetting.findMany({
        where: { key: { in: ["ads.enabled", "ads.publisherId", "ads.adsTxtContent"] } },
      });

      const entries = [
        ["ads.enabled", enabled],
        ["ads.publisherId", publisherId ?? ""],
        ["ads.adsTxtContent", adsTxtContent ?? ""],
      ] as const;

      for (const [key, value] of entries) {
        await tx.siteSetting.upsert({
          where: { key },
          create: { key, value: value as never },
          update: { value: value as never },
        });
      }

      await writeAuditLog(tx, {
        actor: user,
        action: "admin.ads.update",
        resourceType: "SiteSetting",
        resourceId: "ads",
        before: before.map((row) => ({ key: row.key, value: row.value })),
        after: { enabled, publisherIdConfigured: Boolean(publisherId), adsTxtConfigured: Boolean(adsTxtContent) },
        context,
      });
    });
  } catch (error) {
    logger.error("No se pudo actualizar la configuración de publicidad", {
      error: error instanceof Error ? error.message : String(error),
    });
    redirect("/admin/publicidad?error=fallo_guardado");
  }

  revalidatePath("/", "layout");
  revalidatePath("/admin/publicidad");
  redirect("/admin/publicidad?ok=actualizado");
}

const adPlacementSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1).max(120),
  publisherId: z.string().trim().max(100).optional(),
  adSlotId: z.string().trim().max(100).optional(),
  isActive: z.boolean(),
  showOnHome: z.boolean(),
  showOnCalculators: z.boolean(),
  showOnArticles: z.boolean(),
});

export async function updateAdPlacementAction(formData: FormData): Promise<void> {
  const user = await requireAdminPermission("ads.manage");

  const parsed = adPlacementSchema.safeParse({
    id: formData.get("id"),
    name: formData.get("name"),
    publisherId: optional(formData.get("publisherId")),
    adSlotId: optional(formData.get("adSlotId")),
    isActive: formData.get("isActive") === "on",
    showOnHome: formData.get("showOnHome") === "on",
    showOnCalculators: formData.get("showOnCalculators") === "on",
    showOnArticles: formData.get("showOnArticles") === "on",
  });

  if (!parsed.success) redirect("/admin/publicidad?error=datos_invalidos");

  const { id, ...data } = parsed.data;
  const context = await currentAuditContext();

  try {
    await prisma.$transaction(async (tx) => {
      const before = await tx.adPlacement.findUnique({ where: { id } });
      if (!before) throw new Error("Ubicación publicitaria inexistente");

      await tx.adPlacement.update({
        where: { id },
        data: {
          name: data.name,
          publisherId: data.publisherId ?? null,
          adSlotId: data.adSlotId ?? null,
          isActive: data.isActive,
          showOnHome: data.showOnHome,
          showOnCalculators: data.showOnCalculators,
          showOnArticles: data.showOnArticles,
        },
      });

      await writeAuditLog(tx, {
        actor: user,
        action: "admin.ads.placement.update",
        resourceType: "AdPlacement",
        resourceId: id,
        before,
        after: data,
        context,
      });
    });
  } catch (error) {
    logger.error("No se pudo actualizar la ubicación publicitaria", {
      error: error instanceof Error ? error.message : String(error),
    });
    redirect("/admin/publicidad?error=fallo_guardado");
  }

  revalidatePath("/", "layout");
  revalidatePath("/admin/publicidad");
  redirect("/admin/publicidad?ok=ubicacion_actualizada");
}
