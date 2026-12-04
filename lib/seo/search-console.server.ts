import type { Metadata } from "next";

import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import { siteConfig } from "@/lib/site";
import { getSetting } from "@/repositories/settings.repository";

import {
  buildVerificationMetadata,
  describeSearchConsoleStatus,
  normalizeSearchConsoleSite,
  normalizeVerificationToken,
  type SearchConsoleStatus,
} from "./search-console";

/**
 * Lectura en servidor de la configuración de Search Console.
 *
 * Orden de búsqueda del token de verificación:
 * 1. `SiteSetting["seo.googleSiteVerification"]` (preferido).
 * 2. `SEOSetting` con `scope = "google-site-verification"` y el token en
 *    `title` (convención para el panel SEO, que no tiene columna de token).
 *
 * La propiedad (`siteUrl`) sale de `seo.searchConsoleSite`, luego de
 * `GOOGLE_SEARCH_CONSOLE_SITE` y, por último, de `NEXT_PUBLIC_SITE_URL`. Nunca
 * se inventa un dominio.
 */

const SEOSETTING_VERIFICATION_SCOPE = "google-site-verification";

async function readSeoSettingToken(): Promise<string | null> {
  try {
    const row = await prisma.sEOSetting.findUnique({
      where: { scope: SEOSETTING_VERIFICATION_SCOPE },
      select: { title: true },
    });
    return normalizeVerificationToken(row?.title);
  } catch (error) {
    logger.warn("No se pudo leer el token de verificación de Search Console", {
      error: error instanceof Error ? error.message : String(error),
    });
    return null;
  }
}

export async function getSearchConsoleStatus(): Promise<SearchConsoleStatus> {
  const [tokenSetting, siteSetting] = await Promise.all([
    getSetting<unknown>("seo.googleSiteVerification", null),
    getSetting<unknown>("seo.searchConsoleSite", ""),
  ]);

  const token =
    normalizeVerificationToken(tokenSetting) ?? (await readSeoSettingToken());

  const configuredSite =
    normalizeSearchConsoleSite(siteSetting) ??
    normalizeSearchConsoleSite(process.env.GOOGLE_SEARCH_CONSOLE_SITE) ??
    normalizeSearchConsoleSite(siteConfig.url);

  return describeSearchConsoleStatus({
    verificationToken: token,
    siteUrl: configuredSite,
  });
}

/** Metadatos de verificación listos para fusionar con los del layout. */
export async function buildSearchConsoleVerificationMetadata(): Promise<Metadata> {
  const status = await getSearchConsoleStatus();
  return buildVerificationMetadata(status.verificationToken);
}
