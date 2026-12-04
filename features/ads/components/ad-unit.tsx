"use client";

import Script from "next/script";
import { useEffect, useRef } from "react";

import { ADSENSE_SCRIPT_SRC } from "../config";
import { useConsent } from "../use-consent";

type AdSenseWindow = Window & {
  adsbygoogle?: Array<Record<string, unknown>>;
};

const PUSH_RETRY_INTERVAL_MS = 250;
const PUSH_MAX_ATTEMPTS = 24; // ~6 s: cubre la carga diferida del script

/**
 * Unidad de AdSense.
 *
 * - No renderiza **nada** hasta que exista consentimiento de publicidad y el
 *   componente servidor haya validado configuración (`AdSlot` ya lo hizo).
 * - Cuando se acepta, reserva el alto mínimo del formato (evita CLS) y carga
 *   el script con `next/script` en `afterInteractive`.
 * - La cola de AdSense puede tardar en existir aunque el script esté cargado;
 *   por eso se reintenta el `push` unas pocas veces en lugar de asumir orden.
 */
export function AdUnit({
  publisherId,
  slotId,
  format,
  minHeight,
}: {
  publisherId: string;
  slotId: string;
  format: string;
  minHeight: number;
}) {
  const consent = useConsent();
  const pushedRef = useRef(false);
  const adsAllowed = consent.ads;

  useEffect(() => {
    if (!adsAllowed || pushedRef.current) return;

    let cancelled = false;
    let attempts = 0;
    let timer: number | undefined;

    const attemptPush = () => {
      if (cancelled || pushedRef.current) return;
      const adsWindow = window as AdSenseWindow;
      if (Array.isArray(adsWindow.adsbygoogle)) {
        try {
          adsWindow.adsbygoogle.push({});
          pushedRef.current = true;
        } catch {
          // El navegador puede bloquear el anuncio; se deja el espacio vacío.
        }
        return;
      }
      attempts += 1;
      if (attempts < PUSH_MAX_ATTEMPTS) {
        timer = window.setTimeout(attemptPush, PUSH_RETRY_INTERVAL_MS);
      }
    };

    attemptPush();

    return () => {
      cancelled = true;
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [adsAllowed, slotId]);

  if (!adsAllowed) return null;

  return (
    <div className="w-full" style={{ minHeight }}>
      <Script
        id="adsense-loader"
        src={`${ADSENSE_SCRIPT_SRC}?client=${encodeURIComponent(publisherId)}`}
        strategy="afterInteractive"
        crossOrigin="anonymous"
      />
      <ins
        className="adsbygoogle block w-full"
        style={{ display: "block", minHeight }}
        data-ad-client={publisherId}
        data-ad-slot={slotId}
        data-ad-format={format}
        data-full-width-responsive="true"
      />
    </div>
  );
}
