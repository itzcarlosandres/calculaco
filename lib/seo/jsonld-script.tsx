import {
  jsonLdGraph,
  type JsonLdNode,
  serializeJsonLd,
} from "./jsonld";

/**
 * Componente servidor seguro para emitir JSON-LD.
 *
 * - Un nodo se emite tal cual; un arreglo se agrupa en un único `@graph`.
 * - La serialización escapa `<`, `>` y `&` (además de U+2028/U+2029), así que
 *   ningún texto del CMS puede cerrar la etiqueta `<script>`.
 * - Es un `<script type="application/ld+json">` nativo: `next/script` es para
 *   JavaScript ejecutable, no para datos estructurados.
 *
 * Uso:
 * ```tsx
 * <JsonLd data={[websiteNode(), organizationNode()]} />
 * ```
 */
export function JsonLd({
  data,
  nonce,
}: {
  data: JsonLdNode | ReadonlyArray<JsonLdNode | null | undefined>;
  /** Nonce para la CSP estricta del panel (el sitio público no lo necesita). */
  nonce?: string;
}) {
  const payload = Array.isArray(data) ? jsonLdGraph(data) : data;

  return (
    <script
      type="application/ld+json"
      nonce={nonce}
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(payload) }}
    />
  );
}
