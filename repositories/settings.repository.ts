import { buildSafeRead } from "@/lib/build-safe";
import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";

/**
 * Lectura de configuración del sitio (SiteSetting) con valor por defecto.
 * Los valores se guardan como JSON; el tipo lo decide quien consulta.
 */

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  try {
    const row = await prisma.siteSetting.findUnique({ where: { key } });
    if (!row) return fallback;
    return row.value as T;
  } catch (error) {
    logger.warn("No se pudo leer la configuración del sitio", {
      key,
      error: error instanceof Error ? error.message : String(error),
    });
    return fallback;
  }
}

export async function getSettings(
  keys: readonly string[],
): Promise<Record<string, unknown>> {
  return buildSafeRead(
    "settings.getSettings",
    async () => {
      const rows = await prisma.siteSetting.findMany({
        where: { key: { in: [...keys] } },
      });
      return Object.fromEntries(rows.map((row) => [row.key, row.value]));
    },
    {},
  );
}

export async function setSetting(
  key: string,
  value: unknown,
  updatedById?: string,
): Promise<void> {
  await prisma.siteSetting.upsert({
    where: { key },
    create: { key, value: value as never, updatedById: updatedById ?? null },
    update: { value: value as never, updatedById: updatedById ?? null },
  });
}
