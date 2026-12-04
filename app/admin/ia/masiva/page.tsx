import type { Metadata } from "next";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { AdminPageHeader } from "@/features/admin/components/page-header";
import { requireAdminPermission } from "@/features/admin/lib/guard";
import { BulkGenerateForm } from "@/features/ai/components/bulk-generate-form";
import { getAiBulkPageData } from "@/features/ai/queries";

export const metadata: Metadata = {
  title: "Generación masiva",
};

export default async function AiBulkPage() {
  await requireAdminPermission("ai.generate");
  const data = await getAiBulkPageData();

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Generación masiva"
        eyebrow="Lotes"
        description={
          <>
            Pega una lista de temas o un CSV con cabecera. Se encolan hasta 50
            trabajos por lote, se deduplican los que ya están activos y se
            reportan los inválidos línea por línea. Nada se genera de inmediato
            en esta petición.
          </>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-h4">Temas del lote</CardTitle>
          <CardDescription>
            Los temas son datos del editor: el worker los renderiza en la
            plantilla y el modelo no debe inventar fuentes.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <BulkGenerateForm categories={data.categories} provider={data.provider} />
        </CardContent>
      </Card>
    </div>
  );
}
