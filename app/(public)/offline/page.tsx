import type { Metadata } from "next";
import Link from "next/link";
import { CloudOff, RefreshCw } from "lucide-react";

import { Container } from "@/components/layout/container";
import { buttonVariants } from "@/components/ui/button";
import { siteConfig } from "@/lib/site";

export const metadata: Metadata = {
  title: "Sin conexión",
  description: "CalculaCO puede seguir calculando sin conexión en las herramientas ya visitadas.",
  robots: { index: false, follow: false },
};

/**
 * Página de respaldo offline (se precarga en el Service Worker).
 *
 * Las calculadoras ya visitadas conservan su snapshot de parámetros en la caché,
 * así que su cálculo sigue funcionando sin red.
 */
export default function OfflinePage() {
  return (
    <Container className="py-16 sm:py-24">
      <div className="mx-auto max-w-xl rounded-2xl border border-border bg-card p-8 text-center shadow-soft">
        <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-warning-soft text-warning-soft-foreground">
          <CloudOff aria-hidden="true" className="size-7" />
        </span>

        <h1 className="mt-5 text-h1 font-bold tracking-tight text-foreground">
          Sin conexión
        </h1>
        <p className="mt-3 text-body text-muted-foreground">
          No pudimos cargar esta página, pero las calculadoras que ya visitaste
          siguen funcionando: el cálculo se ejecuta en tu dispositivo con los
          parámetros legales que se descargaron.
        </p>

        <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Link href="/calculadoras" className={buttonVariants({ size: "lg" })}>
            Ver calculadoras
          </Link>
          <Link
            href="/valores-legales"
            className={buttonVariants({ variant: "outline", size: "lg" })}
          >
            Valores legales
          </Link>
        </div>

        <p className="mt-6 inline-flex items-center gap-2 text-small text-muted-foreground">
          <RefreshCw aria-hidden="true" className="size-4" />
          Cuando vuelva la conexión, recarga la página para ver datos actualizados.
        </p>

        <p className="mt-6 text-caption text-muted-foreground">
          {siteConfig.name} · {siteConfig.tagline}
        </p>
      </div>
    </Container>
  );
}
