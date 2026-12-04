import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { AdminPageHeader } from "@/features/admin/components/page-header";
import { CategoryForm } from "@/features/admin/categories/components/category-form";
import { CategoryDeleteButton } from "@/features/admin/categories/components/category-delete-button";
import { getAdminCategory } from "@/features/admin/categories/queries";
import type { CategoryFormValues } from "@/features/admin/categories/schemas";
import { requireAdminPermission } from "@/features/admin/lib/guard";
import { formatInstant } from "@/lib/format";

export const metadata: Metadata = {
  title: "Editar categoría",
};

type PageProps = {
  params: Promise<{ id: string }>;
};

export default async function EditCategoryPage({ params }: PageProps) {
  await requireAdminPermission("category.manage");
  const { id } = await params;
  const category = await getAdminCategory(id);
  if (!category) notFound();

  const defaultValues: CategoryFormValues = {
    name: category.name,
    slug: category.slug,
    description: category.description ?? "",
    icon: category.icon ?? "",
    color: category.color ?? "",
    kind: category.kind as CategoryFormValues["kind"],
    order: String(category.order),
    isActive: category.isActive,
    seoTitle: category.seoTitle ?? "",
    seoDescription: category.seoDescription ?? "",
  };

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title={`Editar: ${category.name}`}
        eyebrow="Catálogo"
        description={
          <>
            {category.calculatorCount} calculadora(s) y {category.articleCount}{" "}
            artículo(s) asociados. Última actualización{" "}
            {formatInstant(category.updatedAt)}.
          </>
        }
        actions={
          <CategoryDeleteButton
            categoryId={category.id}
            categoryName={category.name}
            calculatorCount={category.calculatorCount}
            articleCount={category.articleCount}
          />
        }
      />
      <CategoryForm mode="edit" categoryId={category.id} defaultValues={defaultValues} />
    </div>
  );
}
