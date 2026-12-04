import type { Metadata } from "next";
import type { ReactNode } from "react";

import { AiNav } from "@/features/ai/components/ai-nav";
import { requireAdminPermission } from "@/features/admin/lib/guard";

export const metadata: Metadata = {
  title: {
    default: "IA",
    template: "%s · IA · Panel CalculaCO",
  },
  description: "Configuración del proveedor, AI Studio y cola de generación.",
};

/**
 * Layout de la sección de IA. Exige `ai.view`; cada página exige además su
 * permiso específico (`ai.manage`, `ai.generate`, `ai.job.manage`).
 */
export default async function AiAdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  await requireAdminPermission("ai.view");

  return (
    <div className="space-y-6">
      <div className="border-b border-border pb-4">
        <p className="pb-3 text-caption font-semibold tracking-wide text-muted-foreground uppercase">
          Inteligencia artificial
        </p>
        <AiNav />
      </div>
      {children}
    </div>
  );
}
