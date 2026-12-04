import type { Metadata } from "next";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { AdminPageHeader } from "@/features/admin/components/page-header";
import { requireAdminPermission } from "@/features/admin/lib/guard";
import { listAdminRoles } from "@/features/admin/users/queries";
import {
  PERMISSIONS,
  PERMISSION_GROUPS,
  ROLE_DEFINITIONS,
  ROLE_KEYS,
  type PermissionKey,
} from "@/lib/permissions";

export const metadata: Metadata = {
  title: "Roles y permisos",
};

/**
 * Matriz de roles y permisos (solo lectura).
 *
 * La fuente de verdad es `lib/permissions.ts` (ROLE_DEFINITIONS). La tabla de
 * `Role` en base de datos se sincroniza con esas definiciones en el seed; desde
 * el panel solo se consulta. Editar permisos por rol queda fuera de este
 * workstream y se reporta como pendiente.
 */

const groupLabels: Record<string, string> = {
  dashboard: "Dashboard",
  calculators: "Calculadoras",
  content: "Contenido",
  ai: "IA",
  parameters: "Parámetros e indicadores",
  seo: "SEO y redirecciones",
  ads: "Publicidad",
  ops: "Operación",
  users: "Usuarios y roles",
  analytics: "Analíticas",
};

export default async function AdminRolesPage() {
  await requireAdminPermission("role.manage");
  const roles = await listAdminRoles();
  const roleByKey = new Map(roles.map((role) => [role.key, role]));

  const permissionsByGroup = PERMISSION_GROUPS.map((group) => ({
    group,
    permissions: (Object.entries(PERMISSIONS) as Array<
      [PermissionKey, (typeof PERMISSIONS)[PermissionKey]]
    >)
      .filter(([, meta]) => meta.group === group)
      .map(([key, meta]) => ({ key, label: meta.label })),
  })).filter((entry) => entry.permissions.length > 0);

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Roles y permisos"
        eyebrow="Sistema"
        description="Matriz de solo lectura generada desde las definiciones del proyecto. Los permisos efectivos de un usuario son la unión de sus roles."
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {ROLE_KEYS.map((roleKey) => {
          const definition = ROLE_DEFINITIONS[roleKey];
          const dbRole = roleByKey.get(roleKey);
          return (
            <Card key={roleKey} className="gap-2 py-5">
              <CardHeader className="gap-1 px-5">
                <CardTitle className="text-h4">{definition.name}</CardTitle>
                <CardDescription>{definition.description}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2 px-5">
                <div className="flex flex-wrap gap-1">
                  <Badge variant="outline">{definition.permissions.length} permisos</Badge>
                  <Badge variant="secondary">
                    {dbRole ? `${dbRole.userCount} usuario(s)` : "Sin fila en BD"}
                  </Badge>
                </div>
                <p className="font-mono text-caption text-muted-foreground">{roleKey}</p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-h4">Matriz de permisos</CardTitle>
          <CardDescription>
            «Sí» indica que el rol incluye el permiso en <code>ROLE_DEFINITIONS</code>.
            La tabla de base de datos debe reflejar la misma configuración (seed).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead scope="col" className="min-w-64">
                  Permiso
                </TableHead>
                {ROLE_KEYS.map((roleKey) => (
                  <TableHead key={roleKey} scope="col" className="text-center">
                    {ROLE_DEFINITIONS[roleKey].name}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {permissionsByGroup.map((group) => (
                <GroupRows key={group.group} group={group} />
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <p className="text-small text-muted-foreground">
        ¿Necesitas cambiar los permisos de un rol? La edición de la matriz no está
        habilitada en este panel: las definiciones viven en{" "}
        <code>lib/permissions.ts</code> y se sincronizan con el seed del proyecto.
      </p>
    </div>
  );
}

function GroupRows({
  group,
}: {
  group: {
    group: string;
    permissions: Array<{ key: PermissionKey; label: string }>;
  };
}) {
  return (
    <>
      <TableRow>
        <TableCell colSpan={ROLE_KEYS.length + 1} className="bg-muted/60">
          <span className="text-caption font-semibold tracking-wide text-muted-foreground uppercase">
            {groupLabels[group.group] ?? group.group}
          </span>
        </TableCell>
      </TableRow>
      {group.permissions.map((permission) => (
        <TableRow key={permission.key}>
          <TableCell>
            <div className="grid gap-0.5">
              <span className="text-small font-medium">{permission.label}</span>
              <span className="font-mono text-caption text-muted-foreground">
                {permission.key}
              </span>
            </div>
          </TableCell>
          {ROLE_KEYS.map((roleKey) => {
            const included = ROLE_DEFINITIONS[roleKey].permissions.includes(
              permission.key,
            );
            return (
              <TableCell key={roleKey} className="text-center">
                {included ? (
                  <Badge variant="success">Sí</Badge>
                ) : (
                  <span className="text-caption text-muted-foreground">—</span>
                )}
              </TableCell>
            );
          })}
        </TableRow>
      ))}
    </>
  );
}
