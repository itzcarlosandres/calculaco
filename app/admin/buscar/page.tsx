import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Search } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { AdminPageHeader } from "@/features/admin/components/page-header";
import { EmptyState } from "@/features/admin/components/empty-state";
import { ADMIN_NAV_ITEMS } from "@/features/admin/nav";
import { searchAdmin, type AdminSearchGroup } from "@/features/admin/search/queries";
import { getSessionUser } from "@/lib/auth/session";
import { hasPermission } from "@/lib/permissions";

export const metadata: Metadata = {
  title: "Buscar en el panel",
};

type SearchPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function AdminSearchPage({ searchParams }: SearchPageProps) {
  const params = await searchParams;
  const rawQuery = Array.isArray(params.q) ? params.q[0] : params.q;
  const query = (rawQuery ?? "").trim().slice(0, 120);

  const user = await getSessionUser();
  const groups = user && query.length >= 2 ? await searchAdmin(query, user) : [];
  const hasResults = groups.some((group) => group.results.length > 0);

  // Secciones del panel que coinciden con el término (siempre visibles para el
  // usuario: se filtran por permiso).
  const sections = user
    ? ADMIN_NAV_ITEMS.filter(
        (item) =>
          hasPermission(user.permissions, item.permission) &&
          (item.label.toLowerCase().includes(query.toLowerCase()) ||
            item.key.includes(query.toLowerCase())),
      )
    : [];

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Buscar en el panel"
        eyebrow="Búsqueda"
        description="Busca calculadoras, categorías, parámetros legales y usuarios. Los resultados respetan los permisos de tu rol."
      />

      <form action="/admin/buscar" method="get" role="search" className="flex gap-2">
        <div className="relative flex-1">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            name="q"
            defaultValue={query}
            placeholder="Escribe al menos 2 caracteres…"
            aria-label="Término de búsqueda"
            className="pl-9"
          />
        </div>
        <Button type="submit">Buscar</Button>
      </form>

      {query.length < 2 ? (
        <EmptyState
          title="Escribe al menos 2 caracteres"
          description="La búsqueda del panel consulta el catálogo, los parámetros legales y los usuarios."
          icon={Search}
        />
      ) : (
        <>
          {sections.length > 0 ? (
            <Card>
              <CardHeader>
                <CardTitle className="text-h4">Secciones del panel</CardTitle>
                <CardDescription>
                  Coincidencias con la navegación administrativa.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ul className="grid gap-2 sm:grid-cols-2">
                  {sections.map((section) => (
                    <li key={section.key}>
                      {section.status === "ready" ? (
                        <Link
                          href={section.href}
                          className="flex items-center justify-between rounded-md border border-border px-3 py-2 text-small font-medium hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          {section.label}
                          <ArrowRight aria-hidden="true" className="size-4" />
                        </Link>
                      ) : (
                        <span className="flex items-center justify-between rounded-md border border-dashed border-border px-3 py-2 text-small text-muted-foreground">
                          {section.label}
                          <Badge variant="outline">Pronto</Badge>
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ) : null}

          {!hasResults ? (
            <EmptyState
              title="Sin resultados"
              description={`No se encontraron registros para «${query}».`}
              icon={Search}
            />
          ) : (
            groups.map((group: AdminSearchGroup) =>
              group.results.length === 0 ? null : (
                <Card key={group.key}>
                  <CardHeader>
                    <CardTitle className="text-h4">{group.label}</CardTitle>
                    <CardDescription>
                      {group.results.length} resultado(s) para «{query}»
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <ul className="grid gap-2">
                      {group.results.map((result) => (
                        <li key={result.key}>
                          <Link
                            href={result.href}
                            className="flex items-center justify-between gap-3 rounded-md border border-border px-3 py-2 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            <span className="min-w-0">
                              <span className="block truncate text-small font-medium text-foreground">
                                {result.title}
                              </span>
                              {result.description ? (
                                <span className="block truncate text-caption text-muted-foreground">
                                  {result.description}
                                </span>
                              ) : null}
                            </span>
                            <ArrowRight
                              aria-hidden="true"
                              className="size-4 shrink-0 text-muted-foreground"
                            />
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </CardContent>
                </Card>
              ),
            )
          )}
        </>
      )}
    </div>
  );
}
