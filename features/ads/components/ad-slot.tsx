import { resolveAdSlot } from "../service";
import type { AdsPageContext } from "../config";
import { AdUnit } from "./ad-unit";

/**
 * Espacio publicitario (Server Component).
 *
 * Devuelve `null` —sin contenedor ni hueco— si la publicidad está desactivada,
 * falta publisher o slot, la ubicación no aplica o la BD falla. Si hay una
 * unidad válida, delega en `AdUnit`, que solo pide el anuncio cuando el
 * visitante aceptó publicidad y reserva el alto mínimo del formato antes de
 * insertarlo (evita CLS).
 *
 * Uso desde una página pública:
 * ```tsx
 * <AdSlot placementKey="after-result" context="calculators" path={canonicalPath} />
 * ```
 */
export async function AdSlot({
  placementKey,
  context,
  path,
  categoryId,
  className,
  minHeight,
}: {
  placementKey: string;
  context: AdsPageContext;
  path: string;
  categoryId?: string | null;
  className?: string;
  minHeight?: number;
}) {
  const slot = await resolveAdSlot({ placementKey, context, path, categoryId });
  if (!slot) return null;

  return (
    <aside
      aria-label="Publicidad"
      data-ad-placement={slot.placementKey}
      className={className}
    >
      <AdUnit
        publisherId={slot.publisherId}
        slotId={slot.adSlotId}
        format={slot.format}
        minHeight={minHeight ?? slot.minHeight}
      />
    </aside>
  );
}
