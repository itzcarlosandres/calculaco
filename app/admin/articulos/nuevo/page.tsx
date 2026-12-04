import type { Metadata } from "next";

import { AdminPageHeader } from "@/features/admin/components/page-header";
import { ArticleForm } from "@/features/admin/articles/components/article-form";
import { allowedArticleStatuses } from "@/features/admin/articles/lib/status";
import type { ArticleFormValues } from "@/features/admin/articles/schemas";
import { forbidden, requirePermission } from "@/lib/auth/session";
import { getArticleFormOptions } from "@/services/article";
import { listMediaChoices } from "@/services/media";

/**
 * `/admin/articulos/nuevo` — alta de artículo.
 *
 * El formulario se renderiza en cliente (editor Tiptap dinámico) y la acción de
 * servidor vuelve a validar permisos, estado y esquema.
 */

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Nuevo artículo",
  robots: { index: false, follow: false },
};

const EMPTY_VALUES: ArticleFormValues = {
  title: "",
  slug: "",
  excerpt: "",
  contentHtml: "",
  categoryId: "",
  tagNames: [],
  featuredMediaId: "",
  status: "DRAFT",
  scheduledAt: "",
  seoTitle: "",
  seoDescription: "",
  canonicalUrl: "",
  ogImage: "",
  faqs: [],
  references: [],
  calculatorIds: [],
  changeNote: "",
};

export default async function NewArticlePage() {
  const user = await requirePermission("article.create");
  if (!user) {
    await forbidden("article.create");
    return null;
  }

  const [options, mediaOptions] = await Promise.all([
    getArticleFormOptions(),
    listMediaChoices(100),
  ]);

  return (
    <div className="grid gap-6">
      <AdminPageHeader
        eyebrow="Contenido · Artículos"
        title="Nuevo artículo"
        description="Se guarda como borrador por defecto. Publicar o aprobar exige permisos editoriales específicos."
      />
      <ArticleForm
        mode="create"
        initialValues={EMPTY_VALUES}
        options={{
          categories: options.categories.map((category) => ({
            id: category.id,
            name: category.name,
          })),
          tags: options.tags.map((tag) => ({
            id: tag.id,
            name: tag.name,
            articleCount: tag.articleCount,
          })),
          calculators: options.calculators.map((calculator) => ({
            id: calculator.id,
            name: calculator.name,
            categoryName: calculator.categoryName,
          })),
          media: mediaOptions.map((item) => ({
            id: item.id,
            url: item.url,
            originalName: item.originalName,
            altText: item.altText,
          })),
        }}
        allowedStatuses={allowedArticleStatuses(user.permissions)}
      />
    </div>
  );
}
