import { cn } from "@/lib/utils";

/**
 * Punto de inserción publicitario local (sin AdSense).
 *
 * Contexto: la publicidad está **desactivada por defecto** en CalculaCO
 * (`SiteSetting.ads.enabled = false`, `ADSENSE_ENABLED=false`). La integración
 * real (AdSense, consentimiento, ads.txt) es otra tarea; aquí solo se dejan los
 * huecos reservados en el layout.
 *
 * - Reserva la altura típica del formato para que, cuando se active un anuncio,
 *   no haya desplazamiento acumulativo (CLS).
 * - Muestra la etiqueta «Espacio publicitario» únicamente en desarrollo; en
 *   producción el hueco queda vacío y `aria-hidden` para no ensuciar la
 *   experiencia ni la semántica hasta que exista publicidad real.
 * - No renderiza iframes, scripts ni cookies de terceros.
 */
export type AdSlotPlaceholderProps = {
  /** Clave de la ubicación en `AdPlacement` (documental). */
  position: string;
  format?: "banner" | "rectangle";
  className?: string;
};

const heights: Record<NonNullable<AdSlotPlaceholderProps["format"]>, string> = {
  banner: "min-h-[100px] sm:min-h-[120px]",
  rectangle: "min-h-[250px]",
};

export function AdSlotPlaceholder({
  position,
  format = "banner",
  className,
}: AdSlotPlaceholderProps) {
  const isDevelopment = process.env.NODE_ENV !== "production";

  return (
    <div
      data-ad-position={position}
      aria-hidden="true"
      className={cn(
        "flex w-full items-center justify-center rounded-lg",
        heights[format],
        isDevelopment
          ? "border border-dashed border-border-strong/60 bg-muted/40"
          : "bg-transparent",
        className,
      )}
    >
      {isDevelopment ? (
        <span className="text-caption font-medium tracking-wide text-muted-foreground uppercase">
          Espacio publicitario
        </span>
      ) : null}
    </div>
  );
}
