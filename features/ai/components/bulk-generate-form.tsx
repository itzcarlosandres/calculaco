"use client";

import Link from "next/link";
import { useActionState, useState } from "react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

import { enqueueBulkAction } from "@/features/ai/actions/generate";
import { AI_JOB_KIND_LABELS } from "@/lib/ai/prompts";
import type { AIProviderAdminView } from "@/lib/ai/settings";

import type { AiCategoryOption } from "../queries";
import {
  AI_STUDIO_KINDS,
  SEARCH_INTENTS,
  type AIStudioKind,
} from "../schemas";
import { EMPTY_AI_ACTION_STATE } from "../types";

/**
 * Generación masiva: pegar temas (uno por línea) o un CSV con cabecera.
 *
 * El servidor interpreta el texto con `parseBulkTopics`, informa duplicados e
 * inválidos y encola hasta 50 trabajos. No se inventan temas ni se descartan
 * errores en silencio.
 */

type Props = {
  categories: AiCategoryOption[];
  provider: AIProviderAdminView | null;
};

export function BulkGenerateForm({ categories, provider }: Props) {
  const [state, action, pending] = useActionState(
    enqueueBulkAction,
    EMPTY_AI_ACTION_STATE,
  );
  const [kind, setKind] = useState<AIStudioKind>("ARTICLE_IDEAS");
  const [category, setCategory] = useState("sin-categoria");

  const providerReady = provider?.configured === true;

  return (
    <div className="grid gap-6">
      {!providerReady ? (
        <Alert variant="warning">
          <AlertTitle>La IA no está configurada</AlertTitle>
          <AlertDescription>
            Los trabajos se encolan, pero el worker no los ejecutará hasta
            configurar la API key en{" "}
            <Link href="/admin/ia/configuracion" className="underline underline-offset-2">
              Configuración
            </Link>
            .
          </AlertDescription>
        </Alert>
      ) : null}

      {state.status !== "idle" && state.message ? (
        <Alert
          variant={
            state.status === "success"
              ? "success"
              : state.status === "warning"
                ? "warning"
                : "destructive"
          }
        >
          <AlertTitle>
            {state.status === "success"
              ? "Lote encolado"
              : state.status === "warning"
                ? "Lote con advertencias"
                : "No se pudo procesar el lote"}
          </AlertTitle>
          <AlertDescription>
            {state.message}
            {state.counts ? (
              <span className="mt-2 flex flex-wrap gap-2">
                <Badge variant="success">Encolados: {state.counts.created}</Badge>
                <Badge variant="info">Duplicados: {state.counts.duplicated}</Badge>
                <Badge variant="warning">Inválidos: {state.counts.invalid}</Badge>
              </span>
            ) : null}
            {state.details && state.details.length > 0 ? (
              <span className="mt-3 block">
                <span className="font-medium">Detalle:</span>
                <ul className="mt-1 list-disc space-y-1 pl-5">
                  {state.details.map((detail) => (
                    <li key={detail}>{detail}</li>
                  ))}
                </ul>
              </span>
            ) : null}
            {state.jobIds && state.jobIds.length > 0 ? (
              <span className="mt-2 block">
                <Link
                  href="/admin/ia/cola"
                  className="font-medium underline underline-offset-2"
                >
                  Ver {state.jobIds.length} trabajo
                  {state.jobIds.length === 1 ? "" : "s"} en la cola
                </Link>
              </span>
            ) : null}
          </AlertDescription>
        </Alert>
      ) : null}

      <form action={action} className="grid gap-6" noValidate>
        <div className="grid gap-2">
          <Label htmlFor="bulk-kind">Tipo de generación</Label>
          <Select
            name="kind"
            value={kind}
            onValueChange={(value) => setKind(value as AIStudioKind)}
          >
            <SelectTrigger id="bulk-kind">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {AI_STUDIO_KINDS.map((option) => (
                <SelectItem key={option} value={option}>
                  {AI_JOB_KIND_LABELS[option] ?? option}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {state.fieldErrors?.kind ? (
            <p role="alert" className="text-small font-medium text-destructive">
              {state.fieldErrors.kind}
            </p>
          ) : null}
        </div>

        <FormField
          id="topicsText"
          label="Temas"
          description="Un tema por línea. También se acepta CSV con cabecera (comas o punto y coma); columnas reconocidas: tema, palabra clave, categoría, intención, tono, público e instrucciones. Máximo 50 temas por lote."
          error={state.fieldErrors?.topicsText}
          required
        >
          <Textarea
            name="topicsText"
            rows={10}
            maxLength={20000}
            required
            placeholder={
              "Cómo se calculan las cesantías\nCómo se liquida la prima de servicios\n…\n\nO bien:\ntema,palabra clave,categoria\nCesantías,cesantías,laboral"
            }
          />
        </FormField>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-2">
            <Label htmlFor="bulk-category">Categoría por defecto</Label>
            <Select
              name="category"
              value={category}
              onValueChange={setCategory}
            >
              <SelectTrigger id="bulk-category">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="sin-categoria">Sin categoría</SelectItem>
                {categories.map((item) => (
                  <SelectItem key={item.slug} value={item.slug}>
                    {item.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-2">
            <Label htmlFor="bulk-intent">Intención de búsqueda por defecto</Label>
            <Select name="searchIntent" defaultValue="informacional">
              <SelectTrigger id="bulk-intent">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SEARCH_INTENTS.map((intent) => (
                  <SelectItem key={intent} value={intent}>
                    {intent}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <FormField
            id="bulk-keyword"
            label="Palabra clave por defecto"
            description="Se usa cuando la línea o CSV no la trae."
            error={state.fieldErrors?.primaryKeyword}
          >
            <Input name="primaryKeyword" maxLength={150} />
          </FormField>

          <FormField
            id="bulk-tone"
            label="Tono por defecto"
            error={state.fieldErrors?.tone}
          >
            <Input
              name="tone"
              defaultValue="informativo, claro y verificable"
              maxLength={120}
            />
          </FormField>

          <FormField
            id="bulk-audience"
            label="Público por defecto"
            error={state.fieldErrors?.audience}
          >
            <Input
              name="audience"
              defaultValue="Personas en Colombia que necesitan entender el tema"
              maxLength={200}
            />
          </FormField>
        </div>

        <FormField
          id="bulk-instructions"
          label="Instrucciones para todo el lote"
          error={state.fieldErrors?.instructions}
        >
          <Textarea
            name="instructions"
            rows={3}
            maxLength={2000}
            placeholder="Ej.: usa el marcador [dato pendiente de verificación] cuando falte una fuente."
          />
        </FormField>

        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={pending}>
            {pending ? "Procesando lote…" : "Encolar lote"}
          </Button>
          <p className="text-small text-muted-foreground">
            Se deduplican los temas activos: si ya existe un trabajo igual, no se
            crea otro. Los inválidos se reportan línea por línea.
          </p>
        </div>
      </form>
    </div>
  );
}
