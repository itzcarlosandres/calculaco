import type { Metadata } from "next";

import { AdminPageHeader } from "@/features/admin/components/page-header";
import { PageForm } from "@/features/admin/pages/components/page-form";
import type { PageFormValues } from "@/features/admin/pages/schemas";
import { forbidden, requirePermission } from "@/lib/auth/session";

/** `/admin/paginas/nueva` — alta de página administrable. */

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Nueva página",
  robots: { index: false, follow: false },
};

const EMPTY_VALUES: PageFormValues = {
  title: "",
  slug: "",
  contentHtml: "",
  status: "DRAFT",
  seoTitle: "",
  seoDescription: "",
  noindex: false,
  changeNote: "",
};

export default async function NewPagePage() {
  const user = await requirePermission("page.manage");
  if (!user) {
    await forbidden("page.manage");
    return null;
  }

  return (
    <div className="grid gap-6">
      <AdminPageHeader
        eyebrow="Contenido · Páginas"
        title="Nueva página"
        description="Se crea como borrador. El slug define la URL pública /paginas/<slug>."
      />
      <PageForm mode="create" initialValues={EMPTY_VALUES} isSystem={false} />
    </div>
  );
}
