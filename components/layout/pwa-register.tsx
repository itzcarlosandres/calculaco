"use client";

import { useEffect } from "react";

/**
 * Registra el Service Worker del PWA.
 *
 * Solo en producción y solo en navegadores compatibles. No se registra en
 * desarrollo para no interferir con la recarga en caliente ni cachear `.next`.
 */
export function PwaRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (typeof window === "undefined") return;
    if (!("serviceWorker" in navigator)) return;

    const controller = new AbortController();

    const register = async () => {
      try {
        await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      } catch {
        // El PWA es una mejora progresiva: si falla, el sitio sigue funcionando.
      }
    };

    if (document.readyState === "complete") {
      void register();
    } else {
      window.addEventListener("load", register, { once: true, signal: controller.signal });
    }

    return () => controller.abort();
  }, []);

  return null;
}
