/**
 * Ubicaciones de menú del sitio. Módulo puro para que puedan usarlo tanto los
 * formularios de cliente como los servicios de servidor (sin arrastrar Prisma).
 *
 * Coincide con el enum `MenuLocation` del esquema.
 */

export const MENU_LOCATIONS = [
  "HEADER",
  "FOOTER",
  "FOOTER_LEGAL",
  "MOBILE",
] as const;

export type MenuLocationValue = (typeof MENU_LOCATIONS)[number];

export const MENU_LOCATION_LABELS: Record<MenuLocationValue, string> = {
  HEADER: "Encabezado",
  FOOTER: "Pie de página",
  FOOTER_LEGAL: "Pie legal",
  MOBILE: "Menú móvil",
};

export const MENU_LOCATION_HINTS: Record<MenuLocationValue, string> = {
  HEADER: "Navegación principal del encabezado del sitio.",
  FOOTER: "Columnas del pie de página (institucional).",
  FOOTER_LEGAL: "Enlaces legales del pie de página.",
  MOBILE: "Menú desplegable en pantallas pequeñas.",
};

export function menuLocationLabel(value: string | null | undefined): string {
  if (!value) return "Sin ubicación";
  return MENU_LOCATION_LABELS[value as MenuLocationValue] ?? value;
}
