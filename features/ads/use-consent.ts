"use client";

import { useSyncExternalStore } from "react";

import {
  CONSENT_CHANGE_EVENT,
  readConsentCookie,
  type ConsentState,
} from "./consent";

/**
 * Hook de consentimiento basado en `useSyncExternalStore`.
 *
 * Evita `setState` dentro de `useEffect` (regla `react-hooks/set-state-in-effect`
 * de React 19) y maneja bien la hidratación: en el servidor y en el primer
 * render del cliente se usa `SERVER_SNAPSHOT`; tras hidratar se lee la cookie.
 * Cualquier cambio (`writeConsent`) despacha un evento y actualiza la caché.
 */

const SERVER_SNAPSHOT: ConsentState = {
  decision: null,
  ads: false,
  analytics: false,
};

let cached: ConsentState | null = null;

function getSnapshot(): ConsentState {
  if (typeof document === "undefined") return SERVER_SNAPSHOT;
  if (cached === null) cached = readConsentCookie();
  return cached;
}

function getServerSnapshot(): ConsentState {
  return SERVER_SNAPSHOT;
}

function subscribe(listener: () => void): () => void {
  if (typeof window === "undefined") return () => {};

  const onConsentChange = (event: Event) => {
    cached =
      (event as CustomEvent<ConsentState>).detail ?? readConsentCookie();
    listener();
  };

  // Otra pestaña pudo cambiar la cookie; al recuperar el foco se relee.
  const onFocus = () => {
    cached = readConsentCookie();
    listener();
  };

  window.addEventListener(CONSENT_CHANGE_EVENT, onConsentChange);
  window.addEventListener("focus", onFocus);
  return () => {
    window.removeEventListener(CONSENT_CHANGE_EVENT, onConsentChange);
    window.removeEventListener("focus", onFocus);
  };
}

export function useConsent(): ConsentState {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

const subscribeToMounted = () => () => {};

/** `false` en SSR y primer render; `true` una vez hidratado. */
export function useHasMounted(): boolean {
  return useSyncExternalStore(
    subscribeToMounted,
    () => true,
    () => false,
  );
}
