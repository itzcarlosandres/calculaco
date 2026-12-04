import { describe, expect, it } from "vitest";

import { buildPageMetadata } from "@/lib/seo/metadata";
import { siteConfig } from "@/lib/site";

describe("buildPageMetadata", () => {
  it("genera canonical absoluto a partir de la ruta interna", () => {
    const metadata = buildPageMetadata({
      title: "Prima de servicios",
      description: "Calcula la prima de servicios.",
      path: "/calculadoras/laboral/prima-de-servicios",
    });

    expect(metadata.alternates?.canonical).toBe(
      `${siteConfig.url}/calculadoras/laboral/prima-de-servicios`,
    );
    expect(metadata.title).toBe("Prima de servicios");
    expect(metadata.description).toBe("Calcula la prima de servicios.");
  });

  it("normaliza dobles barras y query string en el canonical", () => {
    const metadata = buildPageMetadata({
      title: "Cesantías",
      path: "//calculadoras//laboral/cesantias/?utm_source=x",
    });

    expect(metadata.alternates?.canonical).toBe(
      `${siteConfig.url}/calculadoras/laboral/cesantias`,
    );
  });

  it("marca noindex sin seguimiento para borradores o borradores públicos", () => {
    const metadata = buildPageMetadata({
      title: "Borrador",
      path: "/blog/borrador",
      noindex: true,
    });

    expect(metadata.robots).toMatchObject({
      index: false,
      follow: false,
      googleBot: { index: false, follow: false },
    });
  });

  it("mantiene index/follow cuando no se pide noindex", () => {
    const metadata = buildPageMetadata({
      title: "Calculadoras",
      path: "/calculadoras",
    });

    expect(metadata.robots).toMatchObject({
      index: true,
      follow: true,
    });
  });

  it("convierte una imagen relativa en URL absoluta y arma Open Graph/Twitter", () => {
    const metadata = buildPageMetadata({
      title: "Artículo",
      description: "Descripción del artículo.",
      path: "/blog/articulo",
      image: "/media/og/articulo.png",
      imageAlt: "Portada del artículo",
      type: "article",
      publishedTime: "2026-01-10T12:00:00.000Z",
      modifiedTime: "2026-02-01T12:00:00.000Z",
    });

    expect(metadata.openGraph).toMatchObject({
      type: "article",
      url: `${siteConfig.url}/blog/articulo`,
      siteName: siteConfig.name,
      locale: "es_CO",
      images: [
        {
          url: `${siteConfig.url}/media/og/articulo.png`,
          width: 1200,
          height: 630,
          alt: "Portada del artículo",
        },
      ],
      publishedTime: "2026-01-10T12:00:00.000Z",
      modifiedTime: "2026-02-01T12:00:00.000Z",
    });
    expect(metadata.twitter).toMatchObject({
      card: "summary_large_image",
      title: "Artículo",
      description: "Descripción del artículo.",
      images: [`${siteConfig.url}/media/og/articulo.png`],
    });
  });

  it("usa card resumida cuando no hay imagen", () => {
    const metadata = buildPageMetadata({ title: "Sin imagen", path: "/calculadoras" });
    expect(metadata.twitter).toMatchObject({ card: "summary" });
    expect(metadata.openGraph).not.toHaveProperty("images");
  });

  it("publica la home con barra final canónica", () => {
    const metadata = buildPageMetadata({ title: "CalculaCO", path: "/" });
    expect(metadata.alternates?.canonical).toBe(`${siteConfig.url}/`);
  });
});
