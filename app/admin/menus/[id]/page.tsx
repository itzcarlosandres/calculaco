import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Plus } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AdminPageHeader } from "@/features/admin/components/page-header";
import { EmptyState } from "@/features/admin/components/empty-state";
import { MenuForm } from "@/features/admin/menus/components/menu-form";
import { MenuItemForm } from "@/features/admin/menus/components/menu-item-form";
import { MenuItemActions } from "@/features/admin/menus/components/menu-item-actions";
import {
  MENU_LOCATIONS,
  menuLocationLabel,
} from "@/features/admin/menus/lib/locations";
import { forbidden, requirePermission } from "@/lib/auth/session";
import { getMenu } from "@/services/menu";

/**
 * `/admin/menus/[id]` — edición del menú y de sus ítems.
 *
 * El orden se cambia con los botones subir/bajar (transacción atómica) y la
 * jerarquía se limita a un nivel: un ítem raíz con hijos.
 */

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Editar menú",
  robots: { index: false, follow: false },
};

export default async function EditMenuPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requirePermission("menu.manage");
  if (!user) {
    await forbidden("menu.manage");
    return null;
  }

  const { id } = await params;
  const menu = await getMenu(id);
  if (!menu) notFound();

  const roots = menu.items.filter((item) => item.parentId === null);
  const childCount = menu.items.length - roots.length;
  const parentOptions = roots.map((item) => ({ id: item.id, label: item.label }));

  return (
    <div className="grid gap-6">
      <AdminPageHeader
        eyebrow="Contenido · Menús"
        title={menu.name}
        description={
          <span className="inline-flex flex-wrap items-center gap-2">
            <Badge variant="secondary">{menuLocationLabel(menu.location)}</Badge>
            <span className="text-caption">
              key: {menu.key} · {roots.length} ítem(s) principal(es) · {childCount} subítem(s)
            </span>
          </span>
        }
        actions={
          <Button variant="outline" asChild>
            <Link href="/admin/menus">Volver a menús</Link>
          </Button>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>Datos del menú</CardTitle>
        </CardHeader>
        <CardContent>
          <MenuForm
            mode="edit"
            menuId={menu.id}
            initialValues={{
              key: menu.key,
              name: menu.name,
              location: menu.location as (typeof MENU_LOCATIONS)[number],
              isActive: menu.isActive,
            }}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Ítems del menú</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          {menu.items.length === 0 ? (
            <EmptyState
              icon={Plus}
              title="Este menú no tiene ítems"
              description="Añade el primer enlace para que el menú tenga contenido en el sitio."
            />
          ) : (
            <ul className="grid gap-3">
              {roots.map((item, rootIndex) => {
                const children = menu.items.filter(
                  (child) => child.parentId === item.id,
                );
                return (
                  <li key={item.id} className="rounded-lg border border-border p-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="text-small font-medium text-foreground">
                          {item.label}
                        </p>
                        <p className="truncate text-caption text-muted-foreground">
                          {item.url}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {!item.isActive ? <Badge variant="outline">Oculto</Badge> : null}
                        {item.openInNewTab ? (
                          <Badge variant="info">Pestaña nueva</Badge>
                        ) : null}
                        <MenuItemActions
                          itemId={item.id}
                          label={item.label}
                          isFirst={rootIndex === 0}
                          isLast={rootIndex === roots.length - 1}
                        />
                      </div>
                    </div>

                    <details className="mt-2">
                      <summary className="cursor-pointer text-caption text-muted-foreground">
                        Editar este ítem
                      </summary>
                      <div className="mt-2">
                        <MenuItemForm
                          menuId={menu.id}
                          parentOptions={parentOptions}
                          item={{
                            id: item.id,
                            parentId: item.parentId,
                            label: item.label,
                            url: item.url,
                            icon: item.icon,
                            openInNewTab: item.openInNewTab,
                            isActive: item.isActive,
                          }}
                        />
                      </div>
                    </details>

                    {children.length > 0 ? (
                      <ul className="mt-3 grid gap-2 border-l border-border pl-4">
                        {children.map((child, childIndex) => (
                          <li
                            key={child.id}
                            className="rounded-md border border-border p-2"
                          >
                            <div className="flex flex-wrap items-center gap-2">
                              <div className="min-w-0 flex-1">
                                <p className="text-small text-foreground">{child.label}</p>
                                <p className="truncate text-caption text-muted-foreground">
                                  {child.url}
                                </p>
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                {!child.isActive ? (
                                  <Badge variant="outline">Oculto</Badge>
                                ) : null}
                                <MenuItemActions
                                  itemId={child.id}
                                  label={child.label}
                                  isFirst={childIndex === 0}
                                  isLast={childIndex === children.length - 1}
                                />
                              </div>
                            </div>
                            <details className="mt-2">
                              <summary className="cursor-pointer text-caption text-muted-foreground">
                                Editar este subítem
                              </summary>
                              <div className="mt-2">
                                <MenuItemForm
                                  menuId={menu.id}
                                  parentOptions={parentOptions}
                                  item={{
                                    id: child.id,
                                    parentId: child.parentId,
                                    label: child.label,
                                    url: child.url,
                                    icon: child.icon,
                                    openInNewTab: child.openInNewTab,
                                    isActive: child.isActive,
                                  }}
                                />
                              </div>
                            </details>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}

          <details className="rounded-lg border border-dashed border-border-strong/40 p-3">
            <summary className="cursor-pointer text-small font-medium">
              Añadir ítem principal
            </summary>
            <div className="mt-3">
              <MenuItemForm menuId={menu.id} parentOptions={parentOptions} />
            </div>
          </details>
        </CardContent>
      </Card>
    </div>
  );
}
