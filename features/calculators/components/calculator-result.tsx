"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useState } from "react";
import {
  Check,
  Copy,
  FileDown,
  Info,
  Link2,
  Printer,
  Share2,
  TriangleAlert,
} from "lucide-react";

import type { CalcResult } from "@/calculators/types";
import { Button } from "@/components/ui/button";
import { formatCivilDate } from "@/lib/format";
import { cn } from "@/lib/utils";

import {
  breakdownForDisplay,
  headlineForDisplay,
} from "../format";

const ResultChart = dynamic(() => import("./result-chart"), {
  ssr: false,
  loading: () => (
    <div className="h-64 animate-pulse rounded-lg bg-muted" aria-hidden="true" />
  ),
});

export type CalculatorResultViewProps = {
  title: string;
  result: CalcResult;
  plainText: string;
  period: string;
  parameterSources: Array<{
    key: string;
    label: string;
    validFrom: string;
    sourceName: string | null;
    sourceUrl: string | null;
    normativeRef: string | null;
  }>;
  /** Enlace con los datos del cálculo en la URL (nada se guarda en servidor). */
  shareUrl?: string;
};

const EMPHASIS_CLASS: Record<string, string> = {
  primary: "border-primary/30 bg-primary/5 text-foreground",
  positive: "border-success/30 bg-success-soft text-success-soft-foreground",
  warning: "border-warning/30 bg-warning-soft text-warning-soft-foreground",
  neutral: "border-border bg-surface text-foreground",
};

export function CalculatorResultView({
  title,
  result,
  plainText,
  period,
  parameterSources,
  shareUrl,
}: CalculatorResultViewProps) {
  const [copied, setCopied] = useState<"idle" | "copied">("idle");
  const [linkCopied, setLinkCopied] = useState(false);
  const headline = headlineForDisplay(result);
  const rows = breakdownForDisplay(result);

  async function copyResult() {
    try {
      await navigator.clipboard.writeText(plainText);
      setCopied("copied");
      setTimeout(() => setCopied("idle"), 2500);
    } catch {
      setCopied("idle");
    }
  }

  const link = shareUrl || (typeof window !== "undefined" ? window.location.href : "");

  async function shareResult() {
    const shareData = { title, text: plainText, url: link };
    if (typeof navigator.share === "function") {
      try {
        await navigator.share(shareData);
        return;
      } catch {
        // El usuario canceló o no está disponible: se copia el enlace.
      }
    }
    await copyLink();
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link);
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 2500);
    } catch {
      setLinkCopied(false);
    }
  }

  return (
    <div className="space-y-5">
      <section
        aria-labelledby="resultado-titulo"
        className="rounded-xl border border-border bg-card p-5 shadow-soft sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="resultado-titulo" className="text-h3 font-semibold text-foreground">
            Resultado
          </h2>
          <span className="text-small text-muted-foreground">Periodo {period}</span>
        </div>

        <dl className="mt-4 grid gap-3">
          {headline.map((metric) => (
            <div
              key={metric.label}
              className={cn(
                "rounded-lg border p-4",
                EMPHASIS_CLASS[metric.emphasis] ?? EMPHASIS_CLASS.neutral,
              )}
            >
              <dt className="text-small font-medium opacity-80">{metric.label}</dt>
              <dd className="mt-1 text-3xl font-semibold tracking-tight tabular-nums">
                {metric.value}
              </dd>
              {metric.hint && (
                <p className="mt-1 text-small opacity-80">{metric.hint}</p>
              )}
            </div>
          ))}
        </dl>

        <div className="mt-5 flex flex-wrap gap-2 print:hidden">
          <Button type="button" variant="outline" size="sm" onClick={copyResult}>
            {copied === "copied" ? (
              <Check aria-hidden="true" />
            ) : (
              <Copy aria-hidden="true" />
            )}
            {copied === "copied" ? "Copiado" : "Copiar resultado"}
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => window.print()}>
            <Printer aria-hidden="true" />
            Imprimir
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => window.print()}>
            <FileDown aria-hidden="true" />
            Guardar PDF
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={shareResult}>
            <Share2 aria-hidden="true" />
            Compartir
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={copyLink}>
            {linkCopied ? <Check aria-hidden="true" /> : <Link2 aria-hidden="true" />}
            {linkCopied ? "Enlace copiado" : "Copiar enlace"}
          </Button>
        </div>
        <p className="mt-2 text-small text-muted-foreground print:hidden">
          «Guardar PDF» abre el diálogo de impresión. «Copiar enlace» guarda los datos
          del cálculo en la URL: el enlace se puede compartir sin que se almacene nada
          en el servidor.
        </p>
      </section>

      {rows.length > 0 && (
        <section className="rounded-xl border border-border bg-card p-5 sm:p-6">
          <h2 className="text-h3 font-semibold text-foreground">Desglose del cálculo</h2>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-collapse text-body">
              <caption className="sr-only">Desglose de operaciones del resultado</caption>
              <tbody>
                {rows.map((row, index) => (
                  <tr
                    key={`${row.label}-${index}`}
                    className={cn(
                      "border-b border-border last:border-0",
                      row.total && "font-semibold text-foreground",
                    )}
                  >
                    <th
                      scope="row"
                      className={cn(
                        "py-2 pr-4 text-left font-normal text-muted-foreground",
                        row.total && "font-semibold text-foreground",
                        row.indent && "pl-4",
                      )}
                    >
                      {row.label}
                      {row.note && (
                        <span className="block text-small text-muted-foreground">
                          {row.note}
                        </span>
                      )}
                    </th>
                    <td className="py-2 text-right tabular-nums whitespace-nowrap">
                      {row.value}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {result.chart && (
        <section className="rounded-xl border border-border bg-card p-5 sm:p-6">
          <h2 className="text-h3 font-semibold text-foreground">
            {result.chart.caption ?? "Evolución del cálculo"}
          </h2>
          <div className="mt-4 h-72 w-full">
            <ResultChart chart={result.chart} />
          </div>
        </section>
      )}

      {result.warnings.length > 0 && (
        <div className="rounded-xl border border-warning/40 bg-warning-soft p-4">
          <ul className="space-y-2">
            {result.warnings.map((warning) => (
              <li
                key={warning.message}
                className="flex items-start gap-2 text-small text-warning-soft-foreground"
              >
                <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                <span>{warning.message}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {result.notes.length > 0 && (
        <section className="rounded-xl border border-border bg-surface p-4">
          <h2 className="flex items-center gap-2 text-small font-semibold text-foreground">
            <Info aria-hidden="true" className="size-4" />
            Notas del cálculo
          </h2>
          <ul className="mt-2 space-y-1">
            {result.notes.map((note) => (
              <li key={note} className="text-small text-muted-foreground">
                {note}
              </li>
            ))}
          </ul>
        </section>
      )}

      {parameterSources.length > 0 && (
        <details className="rounded-xl border border-border bg-card p-4">
          <summary className="cursor-pointer text-small font-semibold text-foreground">
            Parámetros legales utilizados y su fuente
          </summary>
          <ul className="mt-3 space-y-3">
            {parameterSources.map((source) => (
              <li key={source.key} className="text-small text-muted-foreground">
                <span className="font-medium text-foreground">{source.label}</span>
                {" — "}
                vigente desde {formatCivilDate(source.validFrom)}
                {source.normativeRef ? ` · ${source.normativeRef}` : ""}
                {source.sourceUrl ? (
                  <>
                    {" · "}
                    <a
                      href={source.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                      className="text-primary underline underline-offset-4"
                    >
                      {source.sourceName ?? "Fuente oficial"}
                    </a>
                  </>
                ) : null}
              </li>
            ))}
          </ul>
        </details>
      )}

      <p className="text-small text-muted-foreground">
        Resultado orientativo generado con fórmulas verificables y parámetros con
        vigencia. No sustituye asesoría profesional.{" "}
        <Link
          href="/paginas/metodologia-de-calculo"
          className="text-primary underline underline-offset-4"
        >
          Metodología
        </Link>
        .
      </p>
    </div>
  );
}
