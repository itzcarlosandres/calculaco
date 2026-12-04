/**
 * Convención de paginación de los listados editoriales (`/blog` y `/guias`):
 *
 * - Página 1: ruta base (`/blog`), canonical de sí misma e indexable.
 * - Páginas 2+: `?page=N`, con canonical propio e indexable. Los enlaces de
 *   paginación son `<a href>` reales (rastreables) y no dependen de JavaScript.
 * - Página fuera de rango: se muestra un estado vacío honesto con `noindex`.
 */
export function buildPageHref(basePath: string, page: number): string {
  if (page <= 1) return basePath;
  const params = new URLSearchParams({ page: String(page) });
  return `${basePath}?${params.toString()}`;
}

/** Ventana de páginas visible (máx. 7 elementos) con elipsis como separador. */
export function paginationWindow(
  current: number,
  total: number,
): Array<number | "ellipsis"> {
  if (total <= 7) {
    return Array.from({ length: total }, (_, index) => index + 1);
  }

  const pages = new Set<number>([1, total, current]);
  if (current > 1) pages.add(current - 1);
  if (current < total) pages.add(current + 1);

  const sorted = [...pages].sort((a, b) => a - b);
  const result: Array<number | "ellipsis"> = [];
  for (const page of sorted) {
    const previous = result[result.length - 1];
    if (typeof previous === "number" && page - previous > 1) {
      result.push("ellipsis");
    }
    result.push(page);
  }
  return result;
}
