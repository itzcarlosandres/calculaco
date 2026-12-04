import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { Consent } from "@/features/ads/components/consent";
import { Analytics } from "@/features/analytics/components/analytics";

/**
 * Layout del sitio público: header y footer institucionales.
 * El panel administrativo y las pantallas de autenticación no lo heredan.
 *
 * `Consent` y `Analytics` son no-op mientras la publicidad y GA4 estén
 * desactivados (valores por defecto). No cargan scripts de terceros sin
 * consentimiento explícito del visitante.
 */
export default function PublicLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <main id="contenido-principal" tabIndex={-1} className="flex-1 outline-none">
        {children}
      </main>
      <SiteFooter />
      <Consent />
      <Analytics />
    </div>
  );
}
