/**
 * Orden de los ítems de menú.
 *
 * Los ítems se guardan con un entero `order` por menú (y por padre). Subir o
 * bajar un ítem intercambia su `order` con el vecino inmediato; el resto no se
 * toca, de modo que la operación es atómica y comprobable.
 */

export type OrderableItem = { id: string; order: number };

export type OrderPair = { id: string; order: number };

/** Ordena una copia por `order` y luego por `id` (desempate estable). */
export function sortByOrder<T extends OrderableItem>(items: readonly T[]): T[] {
  return [...items].sort((a, b) =>
    a.order === b.order ? a.id.localeCompare(b.id) : a.order - b.order,
  );
}

/**
 * Calcula los cambios de `order` necesarios para mover el ítem indicado una
 * posición arriba (`-1`) o abajo (`+1`).
 *
 * Devuelve `null` cuando no hay nada que hacer (ya está en el extremo o el ítem
 * no existe). El llamador persiste los pares en una transacción.
 */
export function computeReorder(
  items: readonly OrderableItem[],
  itemId: string,
  direction: "up" | "down",
): OrderPair[] | null {
  const sorted = sortByOrder(items);
  const index = sorted.findIndex((item) => item.id === itemId);
  if (index < 0) return null;

  const targetIndex = direction === "up" ? index - 1 : index + 1;
  if (targetIndex < 0 || targetIndex >= sorted.length) return null;

  const current = sorted[index];
  const neighbour = sorted[targetIndex];
  if (!current || !neighbour) return null;

  // Intercambio de posiciones: si ambos comparten `order` (datos antiguos), se
  // reasigna la secuencia completa para dejar el orden determinista.
  if (current.order === neighbour.order) {
    return sorted.map((item) => {
      const position = sorted.findIndex((candidate) => candidate.id === item.id);
      const newIndex =
        position === index ? targetIndex : position === targetIndex ? index : position;
      return { id: item.id, order: newIndex };
    });
  }

  return [
    { id: current.id, order: neighbour.order },
    { id: neighbour.id, order: current.order },
  ];
}

/**
 * Normaliza el orden de una lista completa a `0..n-1` respetando su secuencia
 * actual (útil al crear o eliminar ítems).
 */
export function normalizeOrders(items: readonly OrderableItem[]): OrderPair[] {
  return sortByOrder(items).map((item, index) => ({ id: item.id, order: index }));
}
