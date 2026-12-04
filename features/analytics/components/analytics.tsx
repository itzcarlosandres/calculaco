import { getAnalyticsConfig } from "../config";
import { AnalyticsProvider } from "./analytics-provider";

/**
 * Wrapper servidor de analítica externa. Se monta una vez en el layout público:
 * ```tsx
 * // app/(public)/layout.tsx
 * <Analytics />
 * ```
 * Con `analytics.enabled` apagado (estado inicial) no renderiza nada.
 */
export async function Analytics() {
  const config = await getAnalyticsConfig();
  return (
    <AnalyticsProvider
      enabled={config.enabled}
      measurementId={config.measurementId}
    />
  );
}
