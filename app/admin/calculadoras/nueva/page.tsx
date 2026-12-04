import type { Metadata } from "next";
import Link from "next/link";

import { AdminPageHeader } from "@/features/admin/components/page-header";
import { CalculatorForm } from "@/features/admin/calculators/components/calculator-form";
import {
  listCalculatorCategoryOptions,
  listEngineOptions,
  listRelatedCalculatorOptions,
} from "@/features/admin/calculators/queries";
import { emptyCalculatorValues } from "@/features/admin/calculators/schemas";
import { requireAdminPermission, userCan } from "@/features/admin/lib/guard";

export const metadata: Metadata = {
  title: "Nueva calculadora",
};

export default async function NewCalculatorPage() {
  const user = await requireAdminPermission("calculator.create");

  const [categories, related] = await Promise.all([
    listCalculatorCategoryOptions(),
    listRelatedCalculatorOptions(),
  ]);

  if (categories.length === 0) {
    return (
      <div className="space-y-6">
        <AdminPageHeader
          title="Nueva calculadora"
          eyebrow="Catálogo"
          description="Antes de crear una calculadora necesitas al menos una categoría activa del catálogo."
        />
        <p className="text-small text-muted-foreground">
          Crea primero una categoría en{" "}
          <Link className="link" href="/admin/categorias/nueva">
            Categorías → Nueva
          </Link>
          .
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Nueva calculadora"
        eyebrow="Catálogo"
        description="Crea la ficha editorial y asóciala a un motor registrado. Se guarda como borrador salvo que tengas permiso de publicación."
      />
      <CalculatorForm
        mode="create"
        categories={categories}
        engines={listEngineOptions()}
        related={related}
        defaultValues={emptyCalculatorValues(categories[0]?.id ?? "")}
        canPublish={userCan(user, "calculator.publish")}
        canArchive={userCan(user, "calculator.delete")}
      />
    </div>
  );
}
