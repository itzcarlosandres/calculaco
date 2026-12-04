import type { Metadata } from "next";

import { AdminPageHeader } from "@/features/admin/components/page-header";
import { CategoryForm } from "@/features/admin/categories/components/category-form";
import { emptyCategoryValues } from "@/features/admin/categories/schemas";
import { requireAdminPermission } from "@/features/admin/lib/guard";

export const metadata: Metadata = {
  title: "Nueva categoría",
};

export default async function NewCategoryPage() {
  await requireAdminPermission("category.manage");

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Nueva categoría"
        eyebrow="Catálogo"
        description="Una categoría agrupa calculadoras o artículos. El slug forma parte de la URL pública y debe ser único."
      />
      <CategoryForm mode="create" defaultValues={emptyCategoryValues()} />
    </div>
  );
}
