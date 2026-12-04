"use client";

import Link from "next/link";

import { writeConsent, type ConsentDecision } from "../consent";
import { useConsent, useHasMounted } from "../use-consent";

/**
 * Banner de consentimiento (client).
 *
 * Solo se muestra cuando hay publicidad o analítica de terceros configurada
 * (`Consent` en `./consent.tsx` decide). Guarda la decisión en cookie y
 * notifica a `AdUnit`/`AnalyticsProvider` para que carguen los scripts solo si
 * se aceptó. No usa patrones oscuros: rechazar es igual de fácil y el sitio
 * sigue funcionando.
 *
 * Limitación declarada: no es una CMP certificada por Google; para tráfico del
 * EEE/Reino Unido AdSense exige una CMP certificada (docs/SEO.md).
 */
export function ConsentBanner({ enabled }: { enabled: boolean }) {
  const consent = useConsent();
  const mounted = useHasMounted();

  if (!enabled || !mounted || consent.decision !== null) return null;

  const choose = (decision: ConsentDecision) => {
    writeConsent(decision);
  };

  return (
    <section
      role="region"
      aria-label="Consentimiento de cookies"
      className="fixed inset-x-0 bottom-0 z-50 border-t border-border bg-background/95 p-4 shadow-lg backdrop-blur supports-[backdrop-filter]:bg-background/90"
    >
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-small text-muted-foreground">
          Usamos cookies necesarias y, con tu permiso, cookies de publicidad y
          analítica. Puedes aceptar o rechazar; rechazar no limita el uso de las
          calculadoras.{" "}
          <Link
            href="/paginas/cookies"
            className="font-medium text-primary underline underline-offset-4"
          >
            Política de cookies
          </Link>
          .
        </p>
        <div className="flex shrink-0 gap-2">
          <button
            type="button"
            onClick={() => choose("rejected")}
            className="inline-flex h-10 items-center justify-center rounded-lg border border-border bg-background px-4 text-small font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            Solo necesarias
          </button>
          <button
            type="button"
            onClick={() => choose("accepted")}
            className="inline-flex h-10 items-center justify-center rounded-lg bg-primary px-4 text-small font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            Aceptar publicidad y analítica
          </button>
        </div>
      </div>
    </section>
  );
}
