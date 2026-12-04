import { BookOpen, Calculator, CircleHelp, ExternalLink } from "lucide-react";

import type { AnyCalculatorDefinition } from "@/calculators/types";

/**
 * Secciones editoriales de una calculadora: fórmulas, ejemplos, preguntas
 * frecuentes y fuentes. Se renderizan desde el registro de código para que la
 * documentación nunca se desincronice del motor que realmente calcula.
 */
export function CalculatorContentSections({
  definition,
}: {
  definition: AnyCalculatorDefinition;
}) {
  return (
    <div className="space-y-10">
      {definition.formulas.length > 0 && (
        <section aria-labelledby="formulas" className="scroll-mt-24">
          <h2
            id="formulas"
            className="flex items-center gap-2 text-h2 font-semibold text-foreground"
          >
            <Calculator aria-hidden="true" className="size-5 text-primary" />
            Fórmulas utilizadas
          </h2>
          <div className="mt-4 space-y-4">
            {definition.formulas.map((formula) => (
              <article
                key={formula.title}
                className="rounded-xl border border-border bg-card p-5"
              >
                <h3 className="text-h4 font-semibold text-foreground">
                  {formula.title}
                </h3>
                <pre className="mt-2 overflow-x-auto rounded-lg bg-surface p-3 text-small text-foreground">
                  <code>{formula.expression}</code>
                </pre>
                <p className="mt-2 text-body text-muted-foreground">
                  {formula.explanation}
                </p>
              </article>
            ))}
          </div>
        </section>
      )}

      {definition.examples.length > 0 && (
        <section aria-labelledby="ejemplos" className="scroll-mt-24">
          <h2
            id="ejemplos"
            className="flex items-center gap-2 text-h2 font-semibold text-foreground"
          >
            <BookOpen aria-hidden="true" className="size-5 text-primary" />
            Ejemplos prácticos
          </h2>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {definition.examples.map((example) => (
              <article
                key={example.title}
                className="rounded-xl border border-border bg-card p-5"
              >
                <h3 className="text-h4 font-semibold text-foreground">
                  {example.title}
                </h3>
                <dl className="mt-2 space-y-1 text-small">
                  {Object.entries(example.inputs).map(([key, value]) => (
                    <div key={key} className="flex justify-between gap-3">
                      <dt className="text-muted-foreground">{key}</dt>
                      <dd className="tabular-nums text-foreground">{String(value)}</dd>
                    </div>
                  ))}
                </dl>
                <p className="mt-3 rounded-lg bg-success-soft px-3 py-2 text-small text-success-soft-foreground">
                  <strong>Resultado:</strong> {example.result}
                </p>
                {example.explanation && (
                  <p className="mt-2 text-small text-muted-foreground">
                    {example.explanation}
                  </p>
                )}
              </article>
            ))}
          </div>
        </section>
      )}

      {definition.faqs.length > 0 && (
        <section aria-labelledby="preguntas-frecuentes" className="scroll-mt-24">
          <h2
            id="preguntas-frecuentes"
            className="flex items-center gap-2 text-h2 font-semibold text-foreground"
          >
            <CircleHelp aria-hidden="true" className="size-5 text-primary" />
            Preguntas frecuentes
          </h2>
          <div className="mt-4 divide-y divide-border rounded-xl border border-border bg-card">
            {definition.faqs.map((faq) => (
              <details key={faq.question} className="group p-5">
                <summary className="cursor-pointer list-none text-h4 font-medium text-foreground marker:hidden focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">
                  {faq.question}
                </summary>
                <p className="mt-2 text-body text-muted-foreground">{faq.answer}</p>
              </details>
            ))}
          </div>
        </section>
      )}

      {definition.sources.length > 0 && (
        <section aria-labelledby="fuentes" className="scroll-mt-24">
          <h2
            id="fuentes"
            className="text-h2 font-semibold text-foreground"
          >
            Fuentes y referencias
          </h2>
          <ul className="mt-4 space-y-2">
            {definition.sources.map((source) => (
              <li
                key={source.label}
                className="rounded-lg border border-border bg-surface px-4 py-3 text-small text-muted-foreground"
              >
                {source.url ? (
                  <a
                    href={source.url}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="inline-flex items-center gap-1 font-medium text-primary underline-offset-4 hover:underline"
                  >
                    {source.label}
                    <ExternalLink aria-hidden="true" className="size-3.5" />
                  </a>
                ) : (
                  <span className="font-medium text-foreground">{source.label}</span>
                )}
                {source.normativeRef && (
                  <span className="mt-1 block">{source.normativeRef}</span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
