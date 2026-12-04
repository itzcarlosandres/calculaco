"use client";

import Script from "next/script";

import { useConsent } from "@/features/ads/use-consent";

/**
 * Carga de GA4 condicionada a configuración + consentimiento.
 *
 * - Si `analytics.enabled`/ID/CSP no están configurados, no renderiza nada.
 * - Si el visitante rechazó o aún no decidió, no se solicita el script.
 * - Cuando acepta, carga `gtag.js` con `next/script` en `afterInteractive`.
 * - `anonymize_ip` activo y sin `user_id`: nunca se envían valores de
 *   calculadoras (la instrumentación en `track.ts` tampoco los tiene).
 */
export function AnalyticsProvider({
  enabled,
  measurementId,
}: {
  enabled: boolean;
  measurementId: string | null;
}) {
  const consent = useConsent();

  if (!enabled || !measurementId || !consent.analytics) return null;

  return (
    <>
      <Script
        id="ga4-script"
        src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`}
        strategy="afterInteractive"
      />
      <Script id="ga4-init" strategy="afterInteractive">
        {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${measurementId}',{anonymize_ip:true});`}
      </Script>
    </>
  );
}
