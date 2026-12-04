"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import * as React from "react";
import { Controller, useFieldArray, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import {
  createArticleAction,
  updateArticleAction,
} from "@/features/admin/articles/actions";
import {
  articleFormSchema,
  type ArticleFormValues,
} from "@/features/admin/articles/schemas";
import {
  articleStatusHint,
} from "@/features/admin/articles/lib/status";
import { RichTextEditor } from "@/features/admin/articles/components/rich-text-editor";
import { articleStatusLabel } from "@/features/admin/format";
import {
  MAX_FAQS,
  MAX_REFERENCES,
} from "@/features/admin/articles/lib/content";
import { SCHEDULE_HELP } from "@/features/admin/articles/lib/datetime";
import { cn } from "@/lib/utils";

/**
 * Formulario de artículo (crear y editar).
 *
 * - Client Component con react-hook-form + Zod; el servidor vuelve a validar.
 * - El editor Tiptap se carga dinámicamente sin SSR.
 * - Solo muestra los estados que el usuario puede guardar: el servidor rechaza
 *   igualmente cualquier intento de publicar o aprobar sin permiso.
 */

export type ArticleFormOptionsProps = {
  categories: { id: string; name: string }[];
  tags: { id: string; name: string; articleCount: number }[];
  calculators: { id: string; name: string; categoryName: string }[];
  media: { id: string; url: string; originalName: string; altText: string | null }[];
};

export type ArticleFormProps = {
  mode: "create" | "edit";
  articleId?: string;
  initialValues: ArticleFormValues;
  options: ArticleFormOptionsProps;
  /** Estados permitidos según los permisos efectivos del usuario. */
  allowedStatuses: ArticleFormValues["status"][];
  previewHref?: string;
  revisionsHref?: string;
};

const selectClassName =
  "flex h-11 w-full rounded-md border border-input bg-card px-3 py-2 text-body text-foreground shadow-soft outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-60";

const textareaClassName = "min-h-24";

export function ArticleForm({
  mode,
  articleId,
  initialValues,
  options,
  allowedStatuses,
  previewHref,
  revisionsHref,
}: ArticleFormProps) {
  const router = useRouter();
  const [formError, setFormError] = React.useState<string | null>(null);
  const [savedAt, setSavedAt] = React.useState<string | null>(null);

  const {
    register,
    control,
    handleSubmit,
    setValue,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ArticleFormValues>({
    resolver: zodResolver(articleFormSchema),
    defaultValues: initialValues,
  });

  const faqsArray = useFieldArray({ control, name: "faqs" });
  const referencesArray = useFieldArray({ control, name: "references" });

  const status = useWatch({ control, name: "status" });
  const tagNames = useWatch({ control, name: "tagNames" });
  const featuredMediaId = useWatch({ control, name: "featuredMediaId" });
  const featuredMedia = options.media.find((item) => item.id === featuredMediaId);

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      const result =
        mode === "create"
          ? await createArticleAction(values)
          : await updateArticleAction(articleId ?? "", values);

      if (!result.ok) {
        if (result.fieldErrors) {
          for (const [field, messages] of Object.entries(result.fieldErrors)) {
            if (field.includes(".")) continue;
            setError(field as keyof ArticleFormValues, {
              type: "server",
              message: messages[0],
            });
          }
        }
        setFormError(result.message);
        toast.error(result.message);
        return;
      }

      toast.success(result.message);
      if (mode === "create") {
        router.push(`/admin/articulos/${result.data.id}`);
      } else {
        setSavedAt(new Date().toLocaleTimeString("es-CO"));
      }
      router.refresh();
    } catch {
      const message =
        "No fue posible guardar el artículo. Revisa tu conexión e inténtalo de nuevo.";
      setFormError(message);
      toast.error(message);
    }
  });

  const addTag = (name: string) => {
    const current = tagNames ?? [];
    if (current.some((tag) => tag.toLowerCase() === name.toLowerCase())) return;
    setValue("tagNames", [...current, name], { shouldDirty: true });
  };

  const removeTag = (name: string) => {
    setValue(
      "tagNames",
      (tagNames ?? []).filter((tag) => tag !== name),
      { shouldDirty: true },
    );
  };

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-6">
      {formError ? (
        <Alert variant="destructive">
          <AlertTitle>No se guardaron los cambios</AlertTitle>
          <AlertDescription>{formError}</AlertDescription>
        </Alert>
      ) : null}

      {savedAt ? (
        <Alert variant="success">
          <AlertTitle>Cambios guardados</AlertTitle>
          <AlertDescription>
            Se creó una nueva revisión del artículo a las {savedAt}.
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Contenido</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4">
              <FormField
                id="article-title"
                label="Título"
                required
                error={errors.title?.message}
              >
                <Input
                  {...register("title")}
                  placeholder="Cómo leer una liquidación laboral en Colombia"
                />
              </FormField>

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  id="article-slug"
                  label="Slug (URL)"
                  description="Se genera desde el título si lo dejas vacío."
                  error={errors.slug?.message}
                >
                  <Input {...register("slug")} placeholder="como-leer-una-liquidacion" />
                </FormField>
                <FormField
                  id="article-excerpt"
                  label="Extracto"
                  description="Resumen para listados y metadatos (máx. 500)."
                  error={errors.excerpt?.message}
                >
                  <Textarea
                    {...register("excerpt")}
                    className={textareaClassName}
                    placeholder="Resumen breve del artículo"
                  />
                </FormField>
              </div>

              <div className="grid gap-2">
                <Label htmlFor="article-content">Contenido</Label>
                <Controller
                  control={control}
                  name="contentHtml"
                  render={({ field }) => (
                    <RichTextEditor
                      id="article-content"
                      value={field.value}
                      onChange={field.onChange}
                      invalid={Boolean(errors.contentHtml)}
                    />
                  )}
                />
                {errors.contentHtml?.message ? (
                  <p role="alert" className="text-small font-medium text-destructive">
                    {errors.contentHtml.message}
                  </p>
                ) : (
                  <p className="text-small text-muted-foreground">
                    El HTML se sanitiza antes de guardarse: solo se permiten
                    etiquetas seguras (títulos, listas, enlaces, imágenes).
                  </p>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Preguntas frecuentes</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3">
              <p className="text-small text-muted-foreground">
                Se publican como datos estructurados FAQ en el sitio (máximo{" "}
                {MAX_FAQS}).
              </p>
              {faqsArray.fields.map((field, index) => (
                <div
                  key={field.id}
                  className="grid gap-2 rounded-md border border-border p-3"
                >
                  <FormField
                    id={`faq-question-${index}`}
                    label={`Pregunta ${index + 1}`}
                    error={errors.faqs?.[index]?.question?.message}
                  >
                    <Input
                      {...register(`faqs.${index}.question`)}
                      placeholder="¿Qué es la prima de servicios?"
                    />
                  </FormField>
                  <FormField
                    id={`faq-answer-${index}`}
                    label="Respuesta"
                    error={errors.faqs?.[index]?.answer?.message}
                  >
                    <Textarea
                      {...register(`faqs.${index}.answer`)}
                      className={textareaClassName}
                      placeholder="Respuesta breve y verificable"
                    />
                  </FormField>
                  <div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => faqsArray.remove(index)}
                    >
                      <Trash2 aria-hidden="true" className="size-4" />
                      Quitar pregunta
                    </Button>
                  </div>
                </div>
              ))}
              <div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={faqsArray.fields.length >= MAX_FAQS}
                  onClick={() => faqsArray.append({ question: "", answer: "" })}
                >
                  <Plus aria-hidden="true" className="size-4" />
                  Añadir pregunta
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Referencias y fuentes</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3">
              <p className="text-small text-muted-foreground">
                Cita normativa o fuentes consultadas. No inventes URLs: si no
                tienes la fuente, deja el campo vacío (máximo {MAX_REFERENCES}).
              </p>
              {referencesArray.fields.map((field, index) => (
                <div
                  key={field.id}
                  className="grid gap-2 rounded-md border border-border p-3 sm:grid-cols-2"
                >
                  <FormField
                    id={`reference-title-${index}`}
                    label="Referencia"
                    error={errors.references?.[index]?.title?.message}
                  >
                    <Input
                      {...register(`references.${index}.title`)}
                      placeholder="Ley 2101 de 2021, artículo 2"
                    />
                  </FormField>
                  <FormField
                    id={`reference-url-${index}`}
                    label="URL (opcional)"
                    error={errors.references?.[index]?.url?.message}
                  >
                    <Input
                      {...register(`references.${index}.url`)}
                      placeholder="https://www.funcionpublica.gov.co/…"
                    />
                  </FormField>
                  <FormField
                    id={`reference-source-${index}`}
                    label="Entidad o medio"
                    error={errors.references?.[index]?.source?.message}
                  >
                    <Input
                      {...register(`references.${index}.source`)}
                      placeholder="Presidencia de la República"
                    />
                  </FormField>
                  <div className="flex items-end">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => referencesArray.remove(index)}
                    >
                      <Trash2 aria-hidden="true" className="size-4" />
                      Quitar referencia
                    </Button>
                  </div>
                </div>
              ))}
              <div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={referencesArray.fields.length >= MAX_REFERENCES}
                  onClick={() =>
                    referencesArray.append({ title: "", url: "", source: "" })
                  }
                >
                  <Plus aria-hidden="true" className="size-4" />
                  Añadir referencia
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-6 self-start">
          <Card>
            <CardHeader>
              <CardTitle>Publicación</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4">
              <FormField
                id="article-status"
                label="Estado"
                description={articleStatusHint(status)}
                error={errors.status?.message}
              >
                <select
                  id="article-status"
                  className={selectClassName}
                  {...register("status")}
                >
                  {allowedStatuses.map((value) => (
                    <option key={value} value={value}>
                      {articleStatusLabel(value).label}
                    </option>
                  ))}
                </select>
              </FormField>

              {status === "SCHEDULED" ? (
                <FormField
                  id="article-scheduled-at"
                  label="Fecha y hora de publicación"
                  description={SCHEDULE_HELP}
                  error={errors.scheduledAt?.message}
                >
                  <Input
                    type="datetime-local"
                    {...register("scheduledAt")}
                    step={60}
                  />
                </FormField>
              ) : null}

              <FormField
                id="article-category"
                label="Categoría"
                error={errors.categoryId?.message}
              >
                <select
                  id="article-category"
                  className={selectClassName}
                  {...register("categoryId")}
                >
                  <option value="">Sin categoría</option>
                  {options.categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </select>
              </FormField>

              <FormField
                id="article-change-note"
                label="Nota de cambio"
                description="Se guarda en el historial de revisiones."
                error={errors.changeNote?.message}
              >
                <Input
                  {...register("changeNote")}
                  placeholder="Corrección de cifras del ejemplo"
                />
              </FormField>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Etiquetas</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3">
              <div className="flex flex-wrap gap-1.5">
                {(tagNames ?? []).length === 0 ? (
                  <p className="text-small text-muted-foreground">
                    Sin etiquetas. Escribe o elige alguna.
                  </p>
                ) : (
                  (tagNames ?? []).map((tag) => (
                    <Badge key={tag} variant="secondary" asChild>
                      <button
                        type="button"
                        onClick={() => removeTag(tag)}
                        aria-label={`Quitar la etiqueta ${tag}`}
                        className="cursor-pointer"
                      >
                        {tag} ×
                      </button>
                    </Badge>
                  ))
                )}
              </div>
              <Controller
                control={control}
                name="tagNames"
                render={({ field }) => (
                  <Input
                    id="article-tags"
                    aria-label="Etiquetas separadas por comas"
                    value={(field.value ?? []).join(", ")}
                    onChange={(event) =>
                      field.onChange(
                        event.target.value
                          .split(",")
                          .map((tag) => tag.trim())
                          .filter((tag) => tag !== ""),
                      )
                    }
                    placeholder="liquidacion, prestaciones sociales"
                  />
                )}
              />
              {options.tags.length > 0 ? (
                <details className="text-small">
                  <summary className="cursor-pointer text-muted-foreground">
                    Etiquetas existentes
                  </summary>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {options.tags.map((tag) => (
                      <button
                        key={tag.id}
                        type="button"
                        onClick={() => addTag(tag.name)}
                        className="rounded-full border border-border px-2 py-1 text-caption hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        {tag.name} ({tag.articleCount})
                      </button>
                    ))}
                  </div>
                </details>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Imagen destacada</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3">
              <FormField
                id="article-media"
                label="Archivo de la biblioteca"
                description="Se usa en listados y en Open Graph si no defines otra."
                error={errors.featuredMediaId?.message}
              >
                <select
                  id="article-media"
                  className={selectClassName}
                  {...register("featuredMediaId")}
                >
                  <option value="">Sin imagen</option>
                  {options.media.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.originalName}
                    </option>
                  ))}
                </select>
              </FormField>
              {featuredMedia ? (
                <div className="overflow-hidden rounded-md border border-border">
                  {/* Imagen servida por el Route Handler con caché inmutable. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={featuredMedia.url}
                    alt={featuredMedia.altText ?? ""}
                    className="h-32 w-full object-cover"
                    loading="lazy"
                  />
                  <p className="px-2 py-1 text-caption text-muted-foreground">
                    {featuredMedia.altText ?? "Sin texto alternativo"}
                  </p>
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Calculadoras relacionadas</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2">
              <Label htmlFor="article-calculators">
                Selecciona una o varias (Ctrl/Cmd + clic)
              </Label>
              <Controller
                control={control}
                name="calculatorIds"
                render={({ field }) => (
                  <select
                    id="article-calculators"
                    multiple
                    size={8}
                    className="w-full rounded-md border border-input bg-card px-2 py-2 text-small text-foreground shadow-soft outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                    value={field.value ?? []}
                    onChange={(event) =>
                      field.onChange(
                        Array.from(event.target.selectedOptions).map(
                          (option) => option.value,
                        ),
                      )
                    }
                  >
                    {options.calculators.map((calculator) => (
                      <option key={calculator.id} value={calculator.id}>
                        {calculator.name} · {calculator.categoryName}
                      </option>
                    ))}
                  </select>
                )}
              />
              {options.calculators.length === 0 ? (
                <p className="text-small text-muted-foreground">
                  Todavía no hay calculadoras en el catálogo.
                </p>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>SEO</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4">
              <FormField
                id="article-seo-title"
                label="Título SEO"
                description="Máximo 70 caracteres."
                error={errors.seoTitle?.message}
              >
                <Input {...register("seoTitle")} />
              </FormField>
              <FormField
                id="article-seo-description"
                label="Metadescripción"
                description="Máximo 200 caracteres."
                error={errors.seoDescription?.message}
              >
                <Textarea
                  {...register("seoDescription")}
                  className="min-h-20"
                />
              </FormField>
              <FormField
                id="article-canonical"
                label="URL canónica"
                description="Opcional. Solo si el contenido ya existía en otra URL."
                error={errors.canonicalUrl?.message}
              >
                <Input
                  {...register("canonicalUrl")}
                  placeholder="https://calculaco.co/blog/…"
                />
              </FormField>
              <FormField
                id="article-og-image"
                label="Imagen Open Graph"
                description="Opcional. URL absoluta de la imagen para compartir."
                error={errors.ogImage?.message}
              >
                <Input
                  {...register("ogImage")}
                  placeholder="https://calculaco.co/api/media/…"
                />
              </FormField>
              <div className="flex items-start gap-2">
                <p className="text-caption text-muted-foreground">
                  El extracto y la imagen destacada se usan como respaldo de Open
                  Graph cuando no defines una imagen específica.
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      <Separator />

      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting
            ? "Guardando…"
            : mode === "create"
              ? "Crear artículo"
              : "Guardar cambios"}
        </Button>
        {previewHref ? (
          <Button type="button" variant="outline" asChild>
            <a href={previewHref} target="_blank" rel="noopener noreferrer">
              Vista previa
            </a>
          </Button>
        ) : null}
        {revisionsHref ? (
          <Button type="button" variant="ghost" asChild>
            <a href={revisionsHref}>Historial de revisiones</a>
          </Button>
        ) : null}
        <Button type="button" variant="ghost" onClick={() => router.push("/admin/articulos")}>
          Volver al listado
        </Button>
        {status === "PUBLISHED" ? (
          <Badge variant="success" className={cn("ml-auto")}>
            Se publicará en el sitio al guardar
          </Badge>
        ) : null}
      </div>

      <input type="hidden" value={mode} readOnly aria-hidden="true" />
    </form>
  );
}
