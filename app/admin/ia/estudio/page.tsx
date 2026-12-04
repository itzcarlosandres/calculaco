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
import { AiStudioForm } from "@/features/ai/components/ai-studio-form";
import { getAiStudioPageData } from "@/features/ai/queries";

export const metadata: Metadata = {
  title: "AI Studio",
};

export default async function AiStudioPage() {
  await requireAdminPermission("ai.generate");
  const data = await getAiStudioPageData();

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="AI Studio"
        eyebrow="Generación asistida"
        description={
          <>
            Encola un borrador editorial con la plantilla sembrada que
            corresponde al tipo de generación. El trabajo se procesa en segundo
            plano y el resultado queda en <code>PENDING_REVIEW</code>: nunca se
            publica automáticamente ni se inventan datos legales.
          </>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-h4">Nueva generación</CardTitle>
          <CardDescription>
            {data.prompts.length} plantillas activas ·{" "}
            {data.calculators.length} calculadoras publicadas disponibles para
            enlazado interno.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <AiStudioForm
            prompts={data.prompts}
            categories={data.categories}
            calculators={data.calculators}
            provider={data.provider}
          />
        </CardContent>
      </Card>
    </div>
  );
}
