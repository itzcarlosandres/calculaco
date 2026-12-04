import type { Metadata } from "next";
import Link from "next/link";
import { Clock, Mail, MessageSquareText } from "lucide-react";

import { Container } from "@/components/layout/container";
import { breadcrumbList } from "@/features/calculators/jsonld";
import { JsonLd } from "@/features/public/components/json-ld";
import { ContactForm } from "@/features/public/components/contact-form";
import { PageBreadcrumbs } from "@/features/public/components/page-breadcrumbs";
import { buildPageMetadata } from "@/features/public/metadata";
import { siteConfig } from "@/lib/site";
import { absoluteUrl } from "@/services/public/content.service";

export const metadata: Metadata = buildPageMetadata({
  title: "Contacto y sugerencias",
  description:
    "Escríbenos para reportar un error de cálculo, sugerir una calculadora o pedir una corrección. También puedes escribir al correo de contacto de CalculaCO.",
  path: "/contacto",
});

const CONTACT_DESCRIPTION =
  "Escríbenos para reportar un error, sugerir una calculadora o pedir una corrección.";

/**
 * Contacto: formulario real que persiste en `ContactMessage`.
 *
 * El envío de correo automático está desactivado: requiere configurar SMTP
 * (`MAIL_TRANSPORT=smtp` y credenciales `SMTP_*`). Mientras tanto, el equipo
 * revisa los mensajes desde el panel administrativo y responde por correo.
 */
export default function ContactPage() {
  const breadcrumbs = [
    { name: "Inicio", url: siteConfig.url },
    { name: "Contacto", url: absoluteUrl("/contacto") },
  ];

  return (
    <>
      <JsonLd
        nodes={[
          breadcrumbList(breadcrumbs),
          {
            "@context": "https://schema.org",
            "@type": "ContactPage",
            name: "Contacto · CalculaCO",
            description: CONTACT_DESCRIPTION,
            url: absoluteUrl("/contacto"),
            inLanguage: siteConfig.locale,
            isPartOf: {
              "@type": "WebSite",
              name: siteConfig.name,
              url: siteConfig.url,
            },
          },
        ]}
      />

      <Container size="narrow" className="py-10 sm:py-14">
        <PageBreadcrumbs
          items={[{ name: "Inicio", href: "/" }, { name: "Contacto" }]}
        />

        <header className="mt-6">
          <h1 className="text-h1 text-balance font-bold tracking-tight text-foreground">
            Contacto
          </h1>
          <p className="mt-3 text-lead text-pretty text-muted-foreground">
            Cuéntanos qué necesitas. Los reportes de errores de cálculo tienen
            prioridad y se revisan según nuestra política de correcciones.
          </p>
        </header>

        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-border bg-card p-4">
            <h2 className="flex items-center gap-2 text-small font-semibold text-foreground">
              <Mail aria-hidden="true" className="size-4" />
              Correo de contacto
            </h2>
            <a
              href={`mailto:${siteConfig.contactEmail}`}
              className="link mt-2 inline-flex min-h-11 items-center text-small"
            >
              {siteConfig.contactEmail}
            </a>
          </div>
          <div className="rounded-xl border border-border bg-card p-4">
            <h2 className="flex items-center gap-2 text-small font-semibold text-foreground">
              <Clock aria-hidden="true" className="size-4" />
              Tiempo de respuesta
            </h2>
            <p className="mt-2 text-small text-muted-foreground">
              {siteConfig.contactResponseTime}
            </p>
          </div>
        </div>

        <section aria-labelledby="formulario-contacto" className="mt-10">
          <h2
            id="formulario-contacto"
            className="flex items-center gap-2 text-h2 font-semibold text-foreground"
          >
            <MessageSquareText aria-hidden="true" className="size-6" />
            Envíanos un mensaje
          </h2>
          <p className="mt-2 text-small text-muted-foreground">
            No incluyas números de identificación, datos bancarios ni
            información sensible. Para un cálculo concreto, usa la calculadora
            correspondiente.
          </p>

          <div className="mt-6">
            <ContactForm />
          </div>
        </section>

        <footer className="mt-10 border-t border-border pt-6 text-small text-muted-foreground">
          <p>
            También puedes consultar la{" "}
            <Link href="/paginas/privacidad" className="link">
              política de privacidad
            </Link>
            , la{" "}
            <Link href="/paginas/correcciones" className="link">
              política de correcciones
            </Link>{" "}
            y el{" "}
            <Link href="/paginas/aviso-de-responsabilidad" className="link">
              aviso de responsabilidad
            </Link>
            .
          </p>
        </footer>
      </Container>
    </>
  );
}
