import { getAnalyticsConfig } from "@/features/analytics/config";

import { getAdsConfig } from "../service";
import { ConsentBanner } from "./consent-banner";

/**
 * Wrapper servidor del banner de consentimiento.
 *
 * Se monta una sola vez en el layout público:
 * ```tsx
 * // app/(public)/layout.tsx
 * <Consent />
 * ```
 * El banner solo aparece si hay publicidad o GA4 realmente configurados y el
 * visitante aún no decidió. Con ambos apagados (estado inicial del proyecto) no
 * se muestra nada.
 */
export async function Consent() {
  const [ads, analytics] = await Promise.all([getAdsConfig(), getAnalyticsConfig()]);
  return <ConsentBanner enabled={ads.enabled || analytics.enabled} />;
}
