"use client";

import Link from "next/link";
import { useActionState, useState } from "react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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

import { enqueueGenerationAction } from "@/features/ai/actions/generate";
import { AI_JOB_KIND_LABELS } from "@/lib/ai/prompts";
import type { AIProviderAdminView } from "@/lib/ai/settings";

import type {
  AiCalculatorOption,
  AiCategoryOption,
  AiPromptOption,
} from "../queries";
import {
  AI_STUDIO_KINDS,
  CONTENT_LENGTHS,
  SEARCH_INTENTS,
  type AIStudioKind,
} from "../schemas";
import { EMPTY_AI_ACTION_STATE } from "../types";

/**
 * AI Studio: formulario de generación individual.
 *
 * El tipo de generación determina la plantilla sembrada que usará el worker.
 * El botón encola un trabajo; no genera en la petición HTTP (la cola es
 * persistente y el worker es quien llama al proveedor).
 */

type Props = {
  prompts: AiPromptOption[];
  categories: AiCategoryOption[];
  calculators: AiCalculatorOption[];
  provider: AIProviderAdminView | null;
};

export function AiStudioForm({
  prompts,
  categories,
  calculators,
  provider,
}: Props) {
  const [state, action, pending] = useActionState(
    enqueueGenerationAction,
    EMPTY_AI_ACTION_STATE,
  );
  const [kind, setKind] = useState<AIStudioKind>("ARTICLE_FULL");
  const [category, setCategory] = useState<string>("sin-categoria");

  const selectedPrompt = prompts.find((prompt) => prompt.kind === kind);
  const providerReady = provider?.configured === true;

  return (
    <div className="grid gap-6">
      {!providerReady ? (
        <Alert variant="warning">
          <AlertTitle>La IA no está configurada</AlertTitle>
          <AlertDescription>
            Puedes encolar el trabajo, pero quedará en espera hasta que guardes
            una API key válida y habilites el proveedor en{" "}
            <Link href="/admin/ia/configuracion" className="underline underline-offset-2">
              Configuración
            </Link>
            . No se simula ninguna generación.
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
              ? "Trabajo encolado"
              : state.status === "warning"
                ? "Atención"
                : "No se pudo encolar"}
          </AlertTitle>
          <AlertDescription>
            {state.message}
            {state.jobId ? (
              <span className="mt-2 block">
                <Link
                  href="/admin/ia/cola"
                  className="font-medium underline underline-offset-2"
                >
                  Ver en la cola
                </Link>
              </span>
            ) : null}
          </AlertDescription>
        </Alert>
      ) : null}

      <form action={action} className="grid gap-6" noValidate>
        <div className="grid gap-2">
          <Label htmlFor="kind">Tipo de generación</Label>
          <Select
            name="kind"
            value={kind}
            onValueChange={(value) => setKind(value as AIStudioKind)}
          >
            <SelectTrigger id="kind" aria-describedby="kind-help">
              <SelectValue placeholder="Elige el tipo" />
            </SelectTrigger>
            <SelectContent>
              {AI_STUDIO_KINDS.map((option) => (
                <SelectItem key={option} value={option}>
                  {AI_JOB_KIND_LABELS[option] ?? option}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p id="kind-help" className="text-small text-muted-foreground">
            {selectedPrompt
              ? `${selectedPrompt.name}: ${selectedPrompt.description ?? ""} Formato esperado: ${selectedPrompt.expectedFormat ?? "libre"}.`
              : "El tipo define la plantilla editorial que usará el worker."}
          </p>
          {state.fieldErrors?.kind ? (
            <p role="alert" className="text-small font-medium text-destructive">
              {state.fieldErrors.kind}
            </p>
          ) : null}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            id="topic"
            label="Tema"
            description="Tema central del borrador. Es la clave de deduplicación."
            error={state.fieldErrors?.topic}
            required
          >
            <Input
              name="topic"
              placeholder="Ej.: Cómo se calculan las cesantías en Colombia"
              required
              minLength={3}
              maxLength={300}
            />
          </FormField>

          <FormField
            id="primaryKeyword"
            label="Palabra clave principal"
            error={state.fieldErrors?.primaryKeyword}
          >
            <Input
              name="primaryKeyword"
              placeholder="Ej.: cesantías"
              maxLength={150}
            />
          </FormField>
        </div>

        <FormField
          id="secondaryKeywords"
          label="Palabras clave secundarias"
          description="Sepáralas con comas."
          error={state.fieldErrors?.secondaryKeywords}
        >
          <Input
            name="secondaryKeywords"
            placeholder="Ej.: prestaciones sociales, liquidación laboral"
            maxLength={500}
          />
        </FormField>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-2">
            <Label htmlFor="category">Categoría</Label>
            <Select
              name="category"
              value={category}
              onValueChange={setCategory}
            >
              <SelectTrigger id="category">
                <SelectValue placeholder="Sin categoría" />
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
            <Label htmlFor="searchIntent">Intención de búsqueda</Label>
            <Select name="searchIntent" defaultValue="informacional">
              <SelectTrigger id="searchIntent">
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
          <div className="grid gap-2">
            <Label htmlFor="length">Extensión aproximada</Label>
            <Select name="length" defaultValue="1200-1800">
              <SelectTrigger id="length">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CONTENT_LENGTHS.map((option) => (
                  <SelectItem key={option} value={option}>
                    {option} palabras
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <FormField
            id="tone"
            label="Tono"
            error={state.fieldErrors?.tone}
          >
            <Input
              name="tone"
              defaultValue="informativo, claro y verificable"
              maxLength={120}
            />
          </FormField>

          <FormField
            id="audience"
            label="Público objetivo"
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
          id="sources"
          label="Fuentes oficiales proporcionadas por el editor"
          description="Una por línea con el formato: Título | URL | Extracto. Solo se usarán estas fuentes: el modelo no inventa enlaces."
          error={state.fieldErrors?.sources}
        >
          <Textarea
            name="sources"
            rows={4}
            maxLength={6000}
            placeholder={"Ej.: Ley 50 de 1990 | https://www.suin-juriscol.gov.co/… | Artículo 249"}
          />
        </FormField>

        <FormField
          id="relatedCalculators"
          label="Calculadoras relacionadas"
          description="Slugs separados por comas. Se sugieren en el borrador para enlazado interno."
          error={state.fieldErrors?.relatedCalculators}
        >
          <Input
            name="relatedCalculators"
            list="ai-calculator-options"
            placeholder="salario-neto, prima-de-servicios"
            maxLength={1000}
          />
        </FormField>
        <datalist id="ai-calculator-options">
          {calculators.map((calculator) => (
            <option key={calculator.slug} value={calculator.slug}>
              {calculator.name}
            </option>
          ))}
        </datalist>

        <FormField
          id="instructions"
          label="Instrucciones adicionales"
          description="Requisitos editoriales. No incluyas datos personales ni credenciales."
          error={state.fieldErrors?.instructions}
        >
          <Textarea
            name="instructions"
            rows={4}
            maxLength={2000}
            placeholder="Ej.: incluye una sección de preguntas frecuentes y advierte que la normativa puede cambiar."
          />
        </FormField>

        <FormField
          id="targetArticleId"
          label="Actualizar borrador existente (opcional)"
          description="Solo se actualizan artículos en borrador. Un artículo publicado nunca se modifica desde la IA: se crea un borrador nuevo."
          error={state.fieldErrors?.targetArticleId}
        >
          <Input
            name="targetArticleId"
            placeholder="ID interno del artículo"
            maxLength={40}
          />
        </FormField>

        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={pending}>
            {pending ? "Encolando…" : "Encolar generación"}
          </Button>
          <p className="text-small text-muted-foreground">
            El trabajo se procesa en segundo plano. El resultado llega como
            borrador a revisión humana; nunca se publica automáticamente.
          </p>
        </div>
      </form>
    </div>
  );
}
