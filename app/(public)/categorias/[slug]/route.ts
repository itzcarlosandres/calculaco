import { notFound } from "next/navigation";
import { NextResponse } from "next/server";

import { listCategories } from "@/services/calculators.service";

/**
 * `/categorias/[slug]` → 301 a `/calculadoras/[slug]`.
 *
 * Decisión SEO: la página canónica de una categoría es
 * `/calculadoras/[categoria]` (la que usan el menú, los enlaces y el sitemap).
 * Esta ruta histórica responde con un 301 real para no servir contenido
 * duplicado. Si el slug no existe se responde con el 404 del sitio.
 */
export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const { slug } = await context.params;
  const categories = await listCategories();
  const category = categories.find((item) => item.slug === slug);

  if (!category) notFound();

  // Se usa el origen de la propia petición para que el 301 funcione igual en
  // desarrollo, previsualizaciones y producción, sin depender de la variable
  // pública de URL del sitio.
  const target = new URL(`/calculadoras/${category.slug}`, request.url);
  return NextResponse.redirect(target, 301);
}
