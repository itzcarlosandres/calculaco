"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Calculator, CloudOff, RotateCcw, ShieldAlert } from "lucide-react";

import type { FieldSpec } from "@/calculators/types";
import type { LegalParameterSnapshot } from "@/types/legal-parameters";
import { FormField } from "@/components/ui/form-field";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";

import { runCalculatorAction, type CalculatorRunResult } from "../actions";
import { buildDefaultValues } from "../defaults";
import { CalculatorResultView } from "./calculator-result";

/**
 * Ejecutor genérico de una calculadora.
 *
 * Renderiza el formulario a partir de `fields`, valida en el servidor y muestra
 * el resultado sin recargar la página. El resultado inicial llega ya calculado
 * desde el Server Component (`initialResult`), de modo que no hay parpadeo ni
 * una petición en el primer render. La lógica de cálculo nunca vive aquí.
 */

const DEBOUNCE_MS = 450;

type Values = Record<string, string>;

export type CalculatorRunnerProps = {
  slug: string;
  title: string;
  fields: FieldSpec[];
  periods: number[];
  defaultPeriod: string;
  disclaimer: string;
  initialResult: CalculatorRunResult | null;
  /** Valores iniciales (por defecto o compartidos por URL). */
  initialValues?: Record<string, string>;
  /** Periodo inicial (por defecto el año actual o el compartido por URL). */
  initialPeriod?: string;
  /** Snapshot de parámetros de la página: permite calcular sin conexión. */
  snapshot: LegalParameterSnapshot;
};

export function CalculatorRunner({
  slug,
  title,
  fields,
  periods,
  defaultPeriod,
  disclaimer,
  initialResult,
  initialValues,
  initialPeriod,
  snapshot,
}: CalculatorRunnerProps) {
  const startingValues = useMemo(
    () => ({ ...buildDefaultValues(fields), ...(initialValues ?? {}) }),
    [fields, initialValues],
  );
  const [values, setValues] = useState<Values>(startingValues);
  const [period, setPeriod] = useState(initialPeriod ?? defaultPeriod);
  const [state, setState] = useState<CalculatorRunResult | null>(initialResult);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>(
    initialResult && !initialResult.ok && initialResult.error === "invalid-input"
      ? initialResult.fieldErrors
      : {},
  );
  const [pending, setPending] = useState(false);
  const [offlineFallback, setOfflineFallback] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestId = useRef(0);

  const run = useCallback(
    async (nextValues: Values, nextPeriod: string) => {
      const id = ++requestId.current;
      setPending(true);
      setError(null);

      try {
        const response = await runCalculatorAction({
          slug,
          period: nextPeriod,
          values: nextValues,
        });

        // Ignora respuestas antiguas (el usuario siguió escribiendo).
        if (id !== requestId.current) return;

        setState(response);
        setOfflineFallback(false);

        if (!response.ok) {
          setFieldErrors(
            response.error === "invalid-input" ? response.fieldErrors : {},
          );
          setError(response.error === "invalid-input" ? null : response.message);
        } else {
          setFieldErrors({});
        }
      } catch {
        if (id !== requestId.current) return;

        // Sin red: se calcula en el dispositivo con el snapshot de la página.
        try {
          const { computeOffline } = await import("../offline-compute");
          const local = await computeOffline({ slug, values: nextValues, snapshot });
          if (local) {
            setState(local);
            setOfflineFallback(true);
            setError(null);
            return;
          }
        } catch {
          // Si el cálculo local tampoco está disponible, se muestra el error.
        }

        setError("No se pudo calcular. Revisa tu conexión e inténtalo de nuevo.");
      } finally {
        if (id === requestId.current) setPending(false);
      }
    },
    [slug, snapshot],
  );

  const scheduleRun = useCallback(
    (nextValues: Values, nextPeriod: string) => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        void run(nextValues, nextPeriod);
      }, DEBOUNCE_MS);
    },
    [run],
  );

  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  function updateField(name: string, value: string) {
    const next = { ...values, [name]: value };
    setValues(next);
    setFieldErrors((current) => {
      if (!current[name]) return current;
      const rest = { ...current };
      delete rest[name];
      return rest;
    });
    scheduleRun(next, period);
  }

  function updatePeriod(nextPeriod: string) {
    setPeriod(nextPeriod);
    void run(values, nextPeriod);
  }

  function reset() {
    if (timer.current) clearTimeout(timer.current);
    setValues(startingValues);
    setPeriod(initialPeriod ?? defaultPeriod);
    setFieldErrors({});
    void run(startingValues, initialPeriod ?? defaultPeriod);
  }

  /**
   * Enlace compartible con el cálculo: los valores viajan como parámetros de URL
   * (solo los que difieren de los iniciales). No se guarda nada en el servidor.
   */
  const shareUrl = useMemo(() => {
    if (typeof window === "undefined") return "";
    const url = new URL(window.location.href);
    const params = new URLSearchParams();

    for (const field of fields) {
      const value = (values[field.name] ?? "").trim();
      const base = startingValues[field.name] ?? "";
      if (value.length > 0 && value !== base) params.set(field.name, value);
    }

    if (period !== (initialPeriod ?? defaultPeriod)) params.set("periodo", period);

    const qs = params.toString();
    url.search = qs;
    return url.toString();
  }, [values, fields, startingValues, period, initialPeriod, defaultPeriod]);

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (timer.current) clearTimeout(timer.current);
    void run(values, period);
  }

  const visibleFields = fields.filter((field) => !field.advanced);
  const advancedFields = fields.filter((field) => field.advanced);
  const resultSide = state && state.ok ? state : null;
  const blocked = resultSide?.result.blocked;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-start">
      <form
        onSubmit={submit}
        noValidate
        aria-label={`Formulario de ${title}`}
        className="rounded-xl border border-border bg-card p-5 shadow-soft sm:p-6 print:hidden"
      >
        <div className="space-y-5">
          {visibleFields.map((field) => (
            <FieldControl
              key={field.name}
              field={field}
              value={values[field.name] ?? ""}
              error={fieldErrors[field.name]}
              onChange={(value) => updateField(field.name, value)}
            />
          ))}

          {advancedFields.length > 0 && (
            <details className="rounded-lg border border-border bg-surface p-4">
              <summary className="cursor-pointer text-small font-medium text-foreground">
                Opciones avanzadas
              </summary>
              <div className="mt-4 space-y-4">
                {advancedFields.map((field) => (
                  <FieldControl
                    key={field.name}
                    field={field}
                    value={values[field.name] ?? ""}
                    error={fieldErrors[field.name]}
                    onChange={(value) => updateField(field.name, value)}
                  />
                ))}
              </div>
            </details>
          )}

          {periods.length > 1 && (
            <FormField
              id={`${slug}-period`}
              label="Periodo de cálculo"
              description="Usa los parámetros legales vigentes en el periodo seleccionado."
            >
              <select
                id={`${slug}-period`}
                name="period"
                value={period}
                onChange={(event) => updatePeriod(event.target.value)}
                className="h-11 w-full rounded-md border border-input bg-card px-3 text-body text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50"
              >
                {periods.map((option) => (
                  <option key={option} value={String(option)}>
                    {option}
                  </option>
                ))}
              </select>
            </FormField>
          )}
        </div>

        {error && (
          <Alert variant="destructive" className="mt-5">
            <ShieldAlert aria-hidden="true" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={pending}>
            <Calculator aria-hidden="true" />
            {pending ? "Calculando…" : "Calcular"}
          </Button>
          <Button type="button" variant="outline" onClick={reset}>
            <RotateCcw aria-hidden="true" />
            Reiniciar
          </Button>
        </div>

        <p className="mt-4 text-small text-muted-foreground">{disclaimer}</p>
      </form>

      <div aria-live="polite" aria-atomic="false" className="min-w-0">
        {!state && pending && <ResultSkeleton />}

        {!state && !pending && (
          <div className="rounded-xl border border-dashed border-border bg-surface p-6">
            <h2 className="text-h3 font-semibold text-foreground">
              Completa los datos para calcular
            </h2>
            <p className="mt-2 text-body text-muted-foreground">
              Ingresa la información del formulario y el resultado aparecerá aquí, con su
              desglose y las fuentes de los parámetros utilizados.
            </p>
          </div>
        )}

        {state && !state.ok && state.error === "invalid-input" && (
          <Alert className="border-warning/40 bg-warning-soft text-warning-soft-foreground">
            <ShieldAlert aria-hidden="true" />
            <AlertDescription>
              Revisa los campos marcados: hay datos con formato inválido o fuera de
              rango.
            </AlertDescription>
          </Alert>
        )}

        {state && !state.ok && state.error !== "invalid-input" && (
          <Alert variant="destructive">
            <ShieldAlert aria-hidden="true" />
            <AlertDescription>{state.message}</AlertDescription>
          </Alert>
        )}

        {offlineFallback && resultSide && !blocked && (
          <Alert className="mb-3 border-warning/40 bg-warning-soft text-warning-soft-foreground">
            <CloudOff aria-hidden="true" />
            <AlertDescription>
              Sin conexión: el resultado se calculó en tu dispositivo con los
              parámetros descargados. Al recuperar la red se recalcula con datos
              actualizados.
            </AlertDescription>
          </Alert>
        )}

        {blocked && <BlockedResult reason={blocked.reason} missing={blocked.missingParams} />}

        {resultSide && !blocked && (
          <CalculatorResultView
            title={title}
            result={resultSide.result}
            plainText={resultSide.plainText}
            period={resultSide.period}
            parameterSources={resultSide.parameterSources}
            shareUrl={shareUrl}
          />
        )}
      </div>
    </div>
  );
}

function FieldControl({
  field,
  value,
  error,
  onChange,
}: {
  field: FieldSpec;
  value: string;
  error?: string;
  onChange: (value: string) => void;
}) {
  const id = `field-${field.name}`;
  const common = {
    id,
    name: field.name,
    value,
    required: field.required,
    onChange: (
      event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>,
    ) => onChange(event.target.value),
  };

  if (field.type === "select") {
    return (
      <FormField
        id={id}
        label={field.label}
        description={field.help}
        error={error}
        required={field.required}
      >
        <select
          {...common}
          className="h-11 w-full rounded-md border border-input bg-card px-3 text-body text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          {(field.options ?? []).map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </FormField>
    );
  }

  if (field.type === "boolean") {
    return (
      <FormField
        id={id}
        label={field.label}
        description={field.help}
        error={error}
      >
        <label className="flex min-h-11 items-center gap-3 text-body text-foreground">
          <input
            id={id}
            name={field.name}
            type="checkbox"
            checked={value === "true"}
            onChange={(event) => onChange(event.target.checked ? "true" : "false")}
            className="size-5 rounded border-border-strong accent-primary focus-visible:ring-2 focus-visible:ring-ring"
          />
          {field.help ?? "Marcar para activar"}
        </label>
      </FormField>
    );
  }

  const inputMode =
    field.type === "currency" || field.type === "percent" || field.type === "number"
      ? "decimal"
      : field.type === "integer"
        ? "numeric"
        : undefined;

  // Marcado explícito en lugar de `FormField`: el campo tiene un sufijo visual
  // (%, COP) que requiere un contenedor relativo. Si se pasara el contenedor,
  // `FormField` clonaría el `id` y los atributos `aria-*` sobre el `<div>`,
  // generando ids duplicados y `aria-required` inválido (violación axe crítica).
  const descriptionId = field.help ? `${id}-description` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [descriptionId, errorId].filter(Boolean).join(" ") || undefined;

  return (
    <div className="space-y-2">
      <Label htmlFor={id}>
        {field.label}
        {field.required && (
          <span aria-hidden="true" className="ml-1 text-destructive">
            *
          </span>
        )}
      </Label>
      <div className="relative">
        <Input
          id={id}
          name={field.name}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          type={field.type === "date" ? "date" : "text"}
          inputMode={inputMode}
          placeholder={field.placeholder}
          autoComplete="off"
          required={field.required}
          aria-required={field.required || undefined}
          aria-describedby={describedBy}
          aria-invalid={error ? true : undefined}
          className={
            field.unit === "%"
              ? "pr-10"
              : field.type === "currency"
                ? "pr-14"
                : undefined
          }
        />
        {field.unit === "%" && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-small text-muted-foreground"
          >
            %
          </span>
        )}
        {field.type === "currency" && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-small text-muted-foreground"
          >
            COP
          </span>
        )}
      </div>
      {field.help && (
        <p id={descriptionId} className="text-caption text-muted-foreground">
          {field.help}
        </p>
      )}
      {error && (
        <p id={errorId} role="alert" className="text-caption text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

function BlockedResult({ reason, missing }: { reason: string; missing: string[] }) {
  return (
    <div className="rounded-xl border border-warning/40 bg-warning-soft p-6">
      <div className="flex items-start gap-3">
        <ShieldAlert aria-hidden="true" className="mt-0.5 size-5 text-warning" />
        <div className="space-y-2">
          <h2 className="text-h3 font-semibold text-warning-soft-foreground">
            Resultado no disponible
          </h2>
          <p className="text-body text-warning-soft-foreground">{reason}</p>
          {missing.length > 0 && (
            <p className="text-small text-warning-soft-foreground/80">
              Parámetros requeridos:{" "}
              <code className="rounded bg-background/60 px-1.5 py-0.5">
                {missing.join(", ")}
              </code>
            </p>
          )}
          <p className="text-small text-warning-soft-foreground/80">
            Preferimos no mostrar una cifra sin respaldo oficial. Mientras se verifica el
            dato, puedes revisar la{" "}
            <Link
              className="font-medium underline underline-offset-4"
              href="/paginas/metodologia-de-calculo"
            >
              metodología de cálculo
            </Link>
            .
          </p>
        </div>
      </div>
    </div>
  );
}

function ResultSkeleton() {
  return (
    <div className="space-y-4 rounded-xl border border-border bg-card p-5 sm:p-6">
      <Skeleton className="h-5 w-32" />
      <Skeleton className="h-12 w-56" />
      <div className="space-y-2 pt-2">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-5/6" />
        <Skeleton className="h-4 w-4/6" />
      </div>
      <span className="sr-only">Calculando resultado</span>
    </div>
  );
}
