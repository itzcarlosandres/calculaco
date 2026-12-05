"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogOut, Menu, Search } from "lucide-react";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { Logo } from "@/components/layout/logo";
import { logoutAction } from "@/features/auth/actions/logout";
import { AdminNavIconView } from "@/features/admin/components/admin-icons";
import { roleLabel } from "@/features/admin/format";
import {
  filterNavGroups,
  resolveBreadcrumbs,
} from "@/features/admin/nav";
import { cn } from "@/lib/utils";

/**
 * Shell del panel administrativo: sidebar fijo, topbar con buscador, identidad
 * del usuario y cierre de sesión, migas de pan y contenedor del contenido.
 *
 * Es un Client Component porque depende de la ruta activa (`usePathname`) y del
 * estado del panel móvil; los datos del usuario llegan ya resueltos y filtrados
 * desde el layout de servidor.
 */

export type AdminShellUser = {
  name: string;
  email: string;
  image: string | null;
  roles: string[];
};

export type AdminShellProps = {
  user: AdminShellUser;
  permissions: string[];
  children: React.ReactNode;
};

function isActivePath(pathname: string, href: string): boolean {
  if (href === "/admin") return pathname === "/admin" || pathname === "/admin/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

function NavList({
  pathname,
  permissions,
  onNavigate,
}: {
  pathname: string;
  permissions: string[];
  onNavigate?: () => void;
}) {
  const groups = filterNavGroups(permissions);

  return (
    <nav aria-label="Secciones del panel" className="px-3 pb-6">
      {groups.map((group) => {
        return (
          <div key={group.key} className="mt-5 first:mt-2">
            <div className="flex items-center gap-2 px-2 pb-2">
              <p className="text-caption font-semibold tracking-wide text-muted-foreground uppercase">
                {group.label}
              </p>
              <span aria-hidden="true" className="h-px flex-1 bg-border" />
            </div>
            <ul className="grid gap-1">
              {group.items.map((item) => {
                const active = isActivePath(pathname, item.href);
                const isPending = item.status === "pending";

                return (
                  <li key={item.key}>
                    {isPending ? (
                      <span
                        aria-disabled="true"
                        title="Sección en construcción (otro módulo del proyecto)"
                        className="flex min-h-11 items-center gap-2.5 rounded-lg px-2.5 py-2 text-small text-muted-foreground opacity-60"
                      >
                        <span
                          aria-hidden="true"
                          className="grid size-8 shrink-0 place-items-center rounded-lg border border-dashed border-border-strong/60"
                        >
                          <AdminNavIconView name={item.icon} className="size-4" />
                        </span>
                        <span className="flex-1 truncate">{item.label}</span>
                        <Badge variant="outline" className="text-caption">
                          Pronto
                        </Badge>
                      </span>
                    ) : (
                      <Link
                        href={item.href}
                        onClick={onNavigate}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "group relative flex min-h-11 items-center gap-2.5 rounded-lg px-2.5 py-2 text-small font-medium transition-colors",
                          "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card focus-visible:outline-none",
                          active
                            ? "bg-primary/5 text-primary"
                            : "text-muted-foreground hover:bg-muted hover:text-foreground",
                        )}
                      >
                        <span
                          aria-hidden="true"
                          className={cn(
                            "grid size-8 shrink-0 place-items-center rounded-lg border transition-colors",
                            active
                              ? "border-primary/25 bg-primary/10 text-primary"
                              : "border-transparent bg-muted/70 text-muted-foreground group-hover:border-primary/15 group-hover:bg-primary/10 group-hover:text-primary",
                          )}
                        >
                          <AdminNavIconView name={item.icon} className="size-4" />
                        </span>
                        <span className="flex-1 truncate">{item.label}</span>
                        {active ? (
                          <span
                            aria-hidden="true"
                            className="absolute inset-y-2 left-0 w-0.5 rounded-full bg-primary"
                          />
                        ) : null}
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}

function UserSummary({ user }: { user: AdminShellUser }) {
  const initials =
    user.name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "?";

  return (
    <div className="flex min-w-0 items-center gap-3">
      <Avatar className="size-9">
        <AvatarFallback>{initials}</AvatarFallback>
      </Avatar>
      <div className="min-w-0">
        <p className="truncate text-small font-medium text-foreground">
          {user.name}
        </p>
        <p className="truncate text-caption text-muted-foreground">
          {user.roles.length > 0
            ? user.roles.map(roleLabel).join(" · ")
            : "Sin rol asignado"}
        </p>
      </div>
    </div>
  );
}

function LogoutForm({ compact = false }: { compact?: boolean }) {
  return (
    <form action={logoutAction}>
      <Button
        type="submit"
        variant="ghost"
        size={compact ? "icon" : "sm"}
        aria-label="Cerrar sesión"
        title="Cerrar sesión"
      >
        <LogOut aria-hidden="true" className="size-4" />
        {compact ? <span className="sr-only">Cerrar sesión</span> : "Salir"}
      </Button>
    </form>
  );
}

function Breadcrumbs({ pathname }: { pathname: string }) {
  const crumbs = resolveBreadcrumbs(pathname);

  return (
    <Breadcrumb>
      <BreadcrumbList>
        {crumbs.map((crumb, index) => {
          const isLast = index === crumbs.length - 1;
          return (
            <React.Fragment key={`${crumb.label}-${index}`}>
              <BreadcrumbItem>
                {isLast || !crumb.href ? (
                  <BreadcrumbPage>{crumb.label}</BreadcrumbPage>
                ) : (
                  <BreadcrumbLink asChild>
                    <Link href={crumb.href}>{crumb.label}</Link>
                  </BreadcrumbLink>
                )}
              </BreadcrumbItem>
              {isLast ? null : (
                <BreadcrumbSeparator aria-hidden="true" />
              )}
            </React.Fragment>
          );
        })}
      </BreadcrumbList>
    </Breadcrumb>
  );
}

export function AdminShell({ user, permissions, children }: AdminShellProps) {
  const pathname = usePathname() ?? "/admin";
  const [mobileOpen, setMobileOpen] = React.useState(false);

  return (
    <div className="min-h-dvh bg-background">
      {/* Sidebar fijo (escritorio) */}
      <aside
        aria-label="Navegación del panel"
        className="fixed inset-y-0 left-0 z-30 hidden w-72 flex-col border-r border-border bg-card lg:flex"
      >
        <div className="flex h-16 items-center border-b border-border px-5">
          {/* Sin `aria-label`: el nombre accesible sale del texto visible del
              logo; una etiqueta distinta incumple WCAG 2.5.3
              (label-content-name-mismatch). */}
          <Link
            href="/admin"
            className="rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
          >
            <Logo showTagline />
          </Link>
        </div>
        <ScrollArea className="flex-1">
          <NavList pathname={pathname} permissions={permissions} />
        </ScrollArea>
        <div className="border-t border-border p-4">
          <UserSummary user={user} />
        </div>
      </aside>

      <div className="lg:pl-72">
        {/* Topbar */}
        <header className="sticky top-0 z-20 flex h-16 items-center gap-2 border-b border-border bg-background/95 px-3 backdrop-blur supports-[backdrop-filter]:bg-background/80 sm:px-5">
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden"
              aria-label="Abrir menú del panel"
              onClick={() => setMobileOpen(true)}
            >
              <Menu aria-hidden="true" className="size-5" />
            </Button>
            <SheetContent side="left" className="w-[min(20rem,calc(100%-3rem))] p-0">
              <SheetHeader className="border-b border-border">
                <SheetTitle>Menú del panel</SheetTitle>
                <SheetDescription>
                  Navega entre las secciones administrativas de CalculaCO.
                </SheetDescription>
              </SheetHeader>
              <ScrollArea className="flex-1">
                <NavList
                  pathname={pathname}
                  permissions={permissions}
                  onNavigate={() => setMobileOpen(false)}
                />
              </ScrollArea>
              <div className="border-t border-border p-4">
                <UserSummary user={user} />
                <div className="mt-3">
                  <LogoutForm />
                </div>
              </div>
            </SheetContent>
          </Sheet>

          <Link href="/admin" className="lg:hidden" aria-label="Ir al dashboard">
            <Logo />
          </Link>

          <form
            action="/admin/buscar"
            method="get"
            role="search"
            className="relative ml-auto hidden w-full max-w-sm sm:block"
          >
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              type="search"
              name="q"
              placeholder="Buscar en el panel…"
              aria-label="Buscar en el panel"
              className="pl-9"
            />
          </form>

          <Button
            asChild
            variant="ghost"
            size="icon"
            className="ml-auto sm:hidden"
            aria-label="Buscar en el panel"
          >
            <Link href="/admin/buscar">
              <Search aria-hidden="true" className="size-5" />
              <span className="sr-only">Buscar en el panel</span>
            </Link>
          </Button>

          <div className="ml-auto flex items-center gap-1 sm:ml-2">
            <ThemeToggle />
            <div className="hidden items-center gap-2 border-l border-border pl-3 md:flex">
              {permissions.includes("user.view") ? (
                <Link
                  href="/admin/usuarios"
                  className="rounded-md px-2 py-1 text-small font-medium text-foreground hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {user.name}
                </Link>
              ) : (
                <span className="px-2 py-1 text-small font-medium text-foreground">
                  {user.name}
                </span>
              )}
              {user.roles[0] ? (
                <Badge variant="secondary">{roleLabel(user.roles[0])}</Badge>
              ) : null}
              <LogoutForm compact />
            </div>
          </div>
        </header>

        <div className="px-4 py-6 sm:px-6 lg:px-8">
          <Breadcrumbs pathname={pathname} />
          <main id="contenido-principal" className="mt-4">
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
