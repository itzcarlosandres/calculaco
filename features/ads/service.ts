import { logger } from "@/lib/logger";
import { prisma } from "@/lib/db";
import { getSetting } from "@/repositories/settings.repository";

import {
  isPlacementEligible,
  minHeightForFormat,
  normalizeAdsTxtContent,
  normalizePublisherId,
  type AdsPageContext,
} from "./config";

/**
 * Servicio servidor de publicidad: combina `SiteSetting` + `AdPlacement`.
 *
 * Es la única capa que consulta Prisma. Los componentes reciben datos ya
 * resueltos o `null` (y en ese caso no renderizan nada).
 */

export type AdsConfig = {
  /** Ambos interruptores + publisher válido. */
  enabled: boolean;
  publisherId: string | null;
  adsTxtContent: string;
  /** `SiteSetting["ads.enabled"]` (interruptor editorial). */
  settingEnabled: boolean;
  /** `ADSENSE_ENABLED=true` (habilita orígenes en la CSP). */
  envEnabled: boolean;
};

const AD_SLOT_PATTERN = /^\d{6,20}$/;

export async function getAdsConfig(): Promise<AdsConfig> {
  const [enabledSetting, publisherSetting, adsTxtSetting] = await Promise.all([
    getSetting<unknown>("ads.enabled", false),
    getSetting<unknown>("ads.publisherId", ""),
    getSetting<unknown>("ads.adsTxtContent", ""),
  ]);

  const settingEnabled = enabledSetting === true;
  const publisherId =
    normalizePublisherId(publisherSetting) ??
    normalizePublisherId(process.env.ADSENSE_PUBLISHER_ID);
  const envEnabled = process.env.ADSENSE_ENABLED === "true";

  return {
    enabled: settingEnabled && envEnabled && publisherId !== null,
    publisherId,
    adsTxtContent: normalizeAdsTxtContent(adsTxtSetting),
    settingEnabled,
    envEnabled,
  };
}

export type AdSlotConfig = {
  placementKey: string;
  publisherId: string;
  adSlotId: string;
  format: string;
  minHeight: number;
};

export type ResolveAdSlotInput = {
  placementKey: string;
  context: AdsPageContext;
  path: string;
  categoryId?: string | null;
};

/**
 * Resuelve una ubicación concreta. Devuelve `null` —y el componente no
 * renderiza nada— cuando la publicidad está desactivada, falta publisher o
 * slot, la ubicación está inactiva o no aplica a la página.
 */
export async function resolveAdSlot(
  input: ResolveAdSlotInput,
): Promise<AdSlotConfig | null> {
  const placementKey = input.placementKey.trim();
  if (!placementKey) return null;

  const ads = await getAdsConfig();
  if (!ads.enabled || !ads.publisherId) return null;

  try {
    const placement = await prisma.adPlacement.findUnique({
      where: { key: placementKey },
    });
    if (!placement) return null;

    // Si la ubicación define su propio publisher, debe ser válido: no se cae
    // silenciosamente al global para no mezclar cuentas.
    const configuredPublisher = placement.publisherId?.trim() ?? "";
    const placementPublisher = configuredPublisher
      ? normalizePublisherId(configuredPublisher)
      : null;
    if (configuredPublisher && !placementPublisher) return null;

    const publisherId = placementPublisher ?? ads.publisherId;

    const adSlotId = (placement.adSlotId ?? "").trim();
    if (!AD_SLOT_PATTERN.test(adSlotId)) return null;

    if (
      !isPlacementEligible({
        placement: {
          isActive: placement.isActive,
          showOnHome: placement.showOnHome,
          showOnCalculators: placement.showOnCalculators,
          showOnArticles: placement.showOnArticles,
          categoryIds: placement.categoryIds,
          excludedPaths: placement.excludedPaths,
        },
        context: input.context,
        path: input.path,
        categoryId: input.categoryId ?? null,
      })
    ) {
      return null;
    }

    return {
      placementKey: placement.key,
      publisherId,
      adSlotId,
      format: placement.format,
      minHeight: minHeightForFormat(placement.format),
    };
  } catch (error) {
    logger.warn("No se pudo resolver la ubicación publicitaria", {
      placementKey,
      error: error instanceof Error ? error.message : String(error),
    });
    return null;
  }
}
