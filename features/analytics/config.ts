import { getSetting } from "@/repositories/settings.repository";

/**
 * Configuración de analítica externa (GA4). Desactivada por defecto.
 *
 * Igual que AdSense, requiere dos interruptores:
 * 1. `SiteSetting["analytics.enabled"] = true`.
 * 2. `GA4_MEASUREMENT_ID` definido en el entorno, que además habilita los
 *    orígenes de Google en la CSP de `proxy.ts`.
 *
 * El ID de medición puede venir de `SiteSetting["analytics.ga4MeasurementId"]`
 * o de la variable de entorno (misma cuenta). Sin ID válido no se carga nada y
 * la analítica interna (`/api/analytics/event`) sigue funcionando por sí sola.
 */

const GA4_MEASUREMENT_ID_PATTERN = /^G-[A-Z0-9]{4,20}$/;

export type AnalyticsConfig = {
  enabled: boolean;
  measurementId: string | null;
  settingEnabled: boolean;
  /** `GA4_MEASUREMENT_ID` presente: habilita los orígenes en la CSP. */
  cspEnabled: boolean;
};

export function normalizeGa4MeasurementId(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const measurementId = value.trim().toUpperCase();
  return GA4_MEASUREMENT_ID_PATTERN.test(measurementId) ? measurementId : null;
}

export async function getAnalyticsConfig(): Promise<AnalyticsConfig> {
  const [enabledSetting, measurementSetting] = await Promise.all([
    getSetting<unknown>("analytics.enabled", false),
    getSetting<unknown>("analytics.ga4MeasurementId", ""),
  ]);

  const settingEnabled = enabledSetting === true;
  const measurementId =
    normalizeGa4MeasurementId(measurementSetting) ??
    normalizeGa4MeasurementId(process.env.GA4_MEASUREMENT_ID);
  const cspEnabled = Boolean(process.env.GA4_MEASUREMENT_ID?.trim());

  return {
    enabled: settingEnabled && cspEnabled && measurementId !== null,
    measurementId,
    settingEnabled,
    cspEnabled,
  };
}
