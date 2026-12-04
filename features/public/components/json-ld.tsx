import { jsonLdGraph } from "@/features/calculators/jsonld";

/**
 * Inserta datos estructurados JSON-LD generados por el servidor.
 *
 * - Solo recibe nodos construidos por nosotros a partir de datos del propio
 *   sitio (nunca HTML de usuario).
 * - Serializa con `\u003c` en lugar de `<` para que un título con `</script>`
 *   no pueda cerrar la etiqueta.
 * - `@context` se emite una sola vez en el `@graph`.
 */
export function JsonLd({ nodes }: { nodes: Array<unknown> }) {
  const json = jsonLdGraph(nodes).replace(/</g, "\\u003c");

  return (
    <script
      type="application/ld+json"
      // Contenido generado y escapado por JsonLd; no proviene de HTML de usuario.
      dangerouslySetInnerHTML={{ __html: json }}
    />
  );
}
