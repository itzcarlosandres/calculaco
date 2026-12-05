/**
 * Normalización de texto para la búsqueda interna.
 *
 * Objetivo: que «liquidacion», «Liquidación» y «LIQUIDACION» encuentren lo
 * mismo, y que los sinónimos («aguinaldo» → prima) funcionen. No se usa la
 * extensión `unaccent` de PostgreSQL para no depender de privilegios de
 * superusuario ni de migraciones: el índice es pequeño (catálogo + contenido) y
 * se filtra en memoria con coste despreciable.
 */

/** Convierte a minúsculas sin tildes ni diacríticos, conservando números y letras. */
export function foldText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9ñ\s]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Palabras significativas de una consulta. */
export function tokenize(value: string): string[] {
  return foldText(value)
    .split(" ")
    .filter((token) => token.length > 0);
}

/** Consulta normalizada para `SearchLog.normalized` y para el ranking. */
export function normalizeQuery(value: string): string {
  return foldText(value);
}

/** Limpia la consulta visible: colapsa espacios y limita la longitud. */
export function cleanQuery(value: string): string {
  return value.replace(/\s+/g, " ").trim().slice(0, 120);
}
