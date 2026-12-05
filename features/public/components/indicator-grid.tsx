import { ExternalLink } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import {
  formatCivilDate,
  formatCurrency,
  formatCurrencyExact,
  formatNumber2,
} from "@/lib/format";
import { cn } from "@/lib/utils";
import { safeHttpUrl } from "@/services/public/content.service";
import type { PublicIndicator } from "@/repositories/content.repository";

/**
 * Indicadores económicos con fuente y fecha.
 *
 * Regla editorial: si el indicador no tiene un valor corroborado en base de
 * datos se muestra «Pendiente de actualización» junto con la fuente oficial.
 * Nunca se publica una cifra estimada ni una fecha inventada.
 */

export function formatIndicatorValue(indicator: PublicIndicator): string | null {
  const value = indicator.latestValue?.value;
  if (!value) return null;
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return value;

  if (indicator.unit.includes("%")) return `${formatNumber2(numeric)} %`;
  // La TRM se publica con dos decimales (COP por USD); los valores en pesos
  // enteros se muestran sin decimales.
  if (indicator.unit.includes("USD")) return formatCurrencyExact(numeric, 2);
  if (indicator.unit === "COP" || indicator.unit.startsWith("COP")) {
    return formatCurrency(numeric);
  }
  return formatNumber2(numeric);
}

export function IndicatorGrid({
  indicators,
  className,
}: {
  indicators: PublicIndicator[];
  className?: string;
}) {
  if (indicators.length === 0) {
    return (
      <p className="rounded-xl border border-border bg-card p-6 text-body text-muted-foreground">
        Todavía no hay indicadores económicos configurados en el sitio.
      </p>
    );
  }

  return (
    <ul
      className={cn(
        "grid gap-4 sm:grid-cols-2 lg:grid-cols-4",
        className,
      )}
    >
      {indicators.map((indicator) => {
        const value = formatIndicatorValue(indicator);
        const sourceUrl = safeHttpUrl(indicator.sourceUrl);
        const valueSourceUrl = safeHttpUrl(
          indicator.latestValue?.sourceUrl ?? indicator.sourceUrl,
        );

        return (
          <li key={indicator.id} className="h-full">
            <Card className="h-full gap-4 py-5">
              <CardHeader className="px-5">
                <h3 className="text-h4 font-semibold leading-tight text-foreground">
                  {indicator.name}
                </h3>
                <p className="text-caption text-muted-foreground">
                  {indicator.unit}
                </p>
              </CardHeader>
              <CardContent className="space-y-2 px-5">
                {value && indicator.latestValue ? (
                  <>
                    <p className="text-h2 font-semibold tabular-nums text-foreground">
                      {value}
                    </p>
                    <p className="text-caption text-muted-foreground">
                      {indicator.latestValue.periodLabel}
                      {indicator.latestValue.validFrom
                        ? ` · vigente desde ${formatCivilDate(
                            indicator.latestValue.validFrom.toISOString().slice(0, 10),
                          )}`
                        : ""}
                    </p>
                  </>
                ) : (
                  <Badge variant="warning">Pendiente de actualización</Badge>
                )}

                <p className="text-caption text-muted-foreground">
                  Fuente:{" "}
                  {valueSourceUrl ? (
                    <a
                      href={valueSourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="link inline-flex items-center gap-1"
                    >
                      {indicator.sourceName}
                      <ExternalLink aria-hidden="true" className="size-3" />
                      <span className="sr-only">(se abre en una pestaña nueva)</span>
                    </a>
                  ) : (
                    indicator.sourceName
                  )}
                </p>
                {!value && sourceUrl ? (
                  <p className="text-caption text-muted-foreground">
                    El valor se publicará cuando se corrobore con la fuente oficial.
                  </p>
                ) : null}
              </CardContent>
            </Card>
          </li>
        );
      })}
    </ul>
  );
}
