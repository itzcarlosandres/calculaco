import { normalizePathname } from "@/lib/seo/urls";

/**
 * Reglas puras de publicidad (sin Prisma ni React).
 *
 * Todo está desactivado por defecto. Para que un anuncio se renderice hacen
 * falta **dos interruptores** independientes:
 * 1. `SiteSetting["ads.enabled"] = true` (decisión editorial en el panel).
 * 2. `ADSENSE_ENABLED=true` (habilita los orígenes de AdSense en la CSP de
 *    `proxy.ts`, que se evalúa antes de renderizar y no consulta la BD).
 * Además se requiere un Publisher ID válido y una unidad (`adSlotId`) válida.
 */

export const ADSENSE_SCRIPT_SRC =
  "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js";

/** Publisher ID de AdSense: `ca-pub-` + 16 dígitos. */
const PUBLISHER_ID_PATTERN = /^ca-pub-\d{16}$/;

const MAX_ADS_TXT_LENGTH = 20_000;
const MAX_ADS_TXT_LINE_LENGTH = 500;

export type AdsPageContext = "home" | "calculators" | "articles";

export type PlacementForEligibility = {
  isActive: boolean;
  showOnHome: boolean;
  showOnCalculators: boolean;
  showOnArticles: boolean;
  categoryIds: unknown;
  excludedPaths: unknown;
};

export function normalizePublisherId(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const publisherId = value.trim();
  return PUBLISHER_ID_PATTERN.test(publisherId) ? publisherId : null;
}

/**
 * Normaliza el contenido de `ads.txt`: descarta líneas vacías por exceso de
 * longitud, caracteres de control o intentos de inyectar HTML. Conserva
 * comentarios (`#`) y registros tal como los configuró el administrador; no se
 * genera ninguna línea por defecto (no se inventan cuentas ni certificados).
 */
export function normalizeAdsTxtContent(value: unknown): string {
  if (typeof value !== "string") return "";
  const lines = value
    .slice(0, MAX_ADS_TXT_LENGTH)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && line.length <= MAX_ADS_TXT_LINE_LENGTH)
    .filter((line) => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f<>]/.test(line));

  return lines.join("\n");
}

function toStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

/**
 * Decide si una ubicación aplica a la página actual. La decisión de
 * `ads.enabled`/publisher/slot se hace en la capa de servicio.
 */
export function isPlacementEligible(input: {
  placement: PlacementForEligibility;
  context: AdsPageContext;
  path: string;
  categoryId?: string | null;
}): boolean {
  const { placement, context } = input;
  if (!placement.isActive) return false;
  if (context === "home" && !placement.showOnHome) return false;
  if (context === "calculators" && !placement.showOnCalculators) return false;
  if (context === "articles" && !placement.showOnArticles) return false;

  const pathname = normalizePathname(input.path);

  const excludedPaths = toStringList(placement.excludedPaths).map((path) =>
    normalizePathname(path),
  );
  if (
    excludedPaths.some(
      (excluded) =>
        pathname === excluded || pathname.startsWith(`${excluded}/`),
    )
  ) {
    return false;
  }

  const categoryIds = toStringList(placement.categoryIds);
  if (categoryIds.length > 0) {
    if (!input.categoryId || !categoryIds.includes(input.categoryId)) {
      return false;
    }
  }

  return true;
}

/** Alto reservado por formato para evitar CLS cuando la unidad se monta. */
export function minHeightForFormat(format: string): number {
  switch (format.trim().toLowerCase()) {
    case "vertical":
    case "sky":
      return 600;
    case "horizontal":
    case "banner":
    case "leaderboard":
      return 90;
    case "rectangle":
    case "medium-rectangle":
      return 250;
    case "auto":
    default:
      return 280;
  }
}
