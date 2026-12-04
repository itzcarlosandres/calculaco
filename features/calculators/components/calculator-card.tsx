import Link from "next/link";

import { ArrowRight } from "lucide-react";

import type { PublicCalculator } from "@/services/calculators.service";
import { formatCivilDate } from "@/lib/format";

import { CalculatorIcon } from "../icon-map";

/**
 * Tarjeta de calculadora para listados y secciones del sitio público.
 * Server Component: no envía JavaScript.
 */
export function CalculatorCard({
  calculator,
  featured = false,
}: {
  calculator: PublicCalculator;
  featured?: boolean;
}) {
  const href = `/calculadoras/${calculator.category.slug}/${calculator.slug}`;

  return (
    <article
      className="group relative flex h-full flex-col rounded-xl border border-border bg-card p-5 shadow-soft transition-colors hover:border-primary/40 focus-within:border-primary/40"
      data-featured={featured || undefined}
    >
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <CalculatorIcon name={calculator.icon} className="size-5" />
        </span>
        <div className="min-w-0">
          <h3 className="text-h4 leading-snug font-semibold text-foreground">
            <Link
              href={href}
              className="rounded-sm outline-none after:absolute after:inset-0 after:content-[''] focus-visible:ring-2 focus-visible:ring-ring"
            >
              {calculator.name}
            </Link>
          </h3>
          <p className="mt-1 line-clamp-2 text-small text-muted-foreground">
            {calculator.shortDescription}
          </p>
        </div>
      </div>

      <div className="mt-auto flex items-center justify-between gap-2 pt-4 text-small text-muted-foreground">
        <span>{calculator.category.name}</span>
        <span className="inline-flex items-center gap-1 text-primary">
          Abrir
          <ArrowRight aria-hidden="true" className="size-4 transition-transform group-hover:translate-x-0.5" />
        </span>
      </div>

      {calculator.lastReviewedAt && (
        <p className="mt-1 text-micro text-muted-foreground">
          Revisada el{" "}
          {formatCivilDate(calculator.lastReviewedAt.toISOString().slice(0, 10))}
        </p>
      )}
    </article>
  );
}

export function CalculatorGrid({
  calculators,
}: {
  calculators: PublicCalculator[];
}) {
  if (calculators.length === 0) return null;

  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {calculators.map((calculator) => (
        <li key={calculator.slug} className="h-full">
          <CalculatorCard calculator={calculator} />
        </li>
      ))}
    </ul>
  );
}
