import { cn } from "@/lib/utils";

/**
 * Renderiza HTML sanitizado del CMS con la tipografía del design system.
 *
 * El HTML ya pasó por `sanitizeContentHtml` y, en artículos, por
 * `withHeadingAnchors` (que agrega `id` a h2/h3). Aquí solo se aplican estilos
 * mediante variantes arbitrarias de Tailwind, sin tocar el HTML.
 */
export function ContentHtml({
  html,
  className,
}: {
  html: string;
  className?: string;
}) {
  if (!html) return null;

  return (
    <div
      className={cn(
        "text-body text-pretty text-foreground",
        // Encabezados: el `id` lo agrega `withHeadingAnchors` para la TOC.
        "[&_h2]:mt-10 [&_h2]:scroll-mt-24 [&_h2]:text-h2 [&_h2]:font-semibold [&_h2]:leading-tight [&_h2]:text-foreground",
        "[&_h3]:mt-8 [&_h3]:scroll-mt-24 [&_h3]:text-h3 [&_h3]:font-semibold [&_h3]:text-foreground",
        "[&_h4]:mt-6 [&_h4]:text-h4 [&_h4]:font-semibold [&_h4]:text-foreground",
        // Párrafos y texto en línea.
        "[&_p]:my-4 [&_p]:leading-relaxed",
        "[&_strong]:font-semibold [&_strong]:text-foreground",
        "[&_em]:italic",
        "[&_a]:font-medium [&_a]:text-primary [&_a]:underline [&_a]:underline-offset-4 [&_a]:break-words hover:[&_a]:text-primary-hover",
        "[&_code]:rounded [&_code]:bg-muted [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-small",
        "[&_pre]:my-4 [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:border [&_pre]:border-border [&_pre]:bg-surface-muted [&_pre]:p-4",
        // Listas.
        "[&_ul]:my-4 [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-6",
        "[&_ol]:my-4 [&_ol]:list-decimal [&_ol]:space-y-2 [&_ol]:pl-6",
        "[&_li]:pl-1 [&_li]:leading-relaxed",
        // Citas y separadores.
        "[&_blockquote]:my-6 [&_blockquote]:border-l-4 [&_blockquote]:border-primary/40 [&_blockquote]:bg-muted/50 [&_blockquote]:py-2 [&_blockquote]:pr-4 [&_blockquote]:pl-4 [&_blockquote]:text-muted-foreground [&_blockquote_p]:my-2",
        "[&_hr]:my-8 [&_hr]:border-border",
        // Tablas accesibles (scroll horizontal sin romper el layout móvil).
        "[&_table]:my-6 [&_table]:w-full [&_table]:border-collapse [&_table]:text-small",
        "[&_th]:border [&_th]:border-border [&_th]:bg-surface-muted [&_th]:px-3 [&_th]:py-2 [&_th]:text-left [&_th]:font-semibold",
        "[&_td]:border [&_td]:border-border [&_td]:px-3 [&_td]:py-2 [&_td]:align-top",
        // Imágenes: dimensiones explícitas vienen del HTML sanitizado; nunca
        // se fuerza una altura fija que provoque CLS.
        "[&_img]:my-6 [&_img]:h-auto [&_img]:max-w-full [&_img]:rounded-lg [&_img]:border [&_img]:border-border",
        "[&_figure]:my-6 [&_figcaption]:mt-2 [&_figcaption]:text-caption [&_figcaption]:text-muted-foreground",
        className,
      )}
      // HTML saneado en el servidor con `lib/sanitize.ts`.
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
