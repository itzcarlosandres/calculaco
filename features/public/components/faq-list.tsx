import { ChevronDown } from "lucide-react";

import { cn } from "@/lib/utils";

/**
 * Preguntas frecuentes con `<details>` nativo: el contenido está en el HTML
 * inicial (indexable), funciona sin JavaScript y es accesible por teclado.
 */
export type FaqEntry = { question: string; answer: string };

export function FaqList({
  items,
  className,
  headingLevel = "h3",
}: {
  items: FaqEntry[];
  className?: string;
  headingLevel?: "h2" | "h3";
}) {
  if (items.length === 0) return null;

  return (
    <div className={cn("divide-y divide-border rounded-xl border border-border bg-card px-4 sm:px-6", className)}>
      {items.map((item, index) => {
        const Heading = headingLevel;
        return (
          <details key={`${item.question}-${index}`} className="group py-1">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 rounded-md py-3 text-left text-body font-medium text-foreground outline-none transition-colors hover:text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card [&::-webkit-details-marker]:hidden">
              <Heading className="text-body font-medium">{item.question}</Heading>
              <ChevronDown
                aria-hidden="true"
                className="size-5 shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-180"
              />
            </summary>
            <p className="max-w-prose pb-4 text-small leading-relaxed text-muted-foreground">
              {item.answer}
            </p>
          </details>
        );
      })}
    </div>
  );
}
