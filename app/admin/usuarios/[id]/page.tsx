import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { StatusBadge } from "@/features/admin/components/status-badge";
import { UserAdminActions } from "@/features/admin/users/components/user-admin-actions";
import { UserRolesForm } from "@/features/admin/users/components/user-roles-form";
import { getAdminUser, listAdminRoles } from "@/features/admin/users/queries";
import { requireAdminPermission } from "@/features/admin/lib/guard";
import { roleLabel, userStatusLabel } from "@/features/admin/format";
import { listActiveSessions } from "@/services/auth/sessions";
import { formatInstant } from "@/lib/format";
import { hasPermission } from "@/lib/permissions";

export const metadata: Metadata = {
  title: "Gestionar usuario",
};

type PageProps = {
  params: Promise<{ id: string }>;
};

export default async function UserDetailPage({ params }: PageProps) {
  const actor = await requireAdminPermission("user.view");
  const { id } = await params;

  const user = await getAdminUser(id);
  if (!user) notFound();

  const canManage = hasPermission(actor.permissions, "user.manage");
  const canManageRoles = hasPermission(actor.permissions, "role.manage");
  const isSelf = actor.id === user.id;
  const status = userStatusLabel(user.status);

  const [roleOptions, sessions] = await Promise.all([
    listAdminRoles(),
    listActiveSessions(user.id, { currentSessionId: actor.sessionId }),
  ]);

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title={user.name}
        eyebrow="Sistema"
        description={
          <>
            {user.email} · creado el {formatInstant(user.createdAt)} · último acceso{" "}
            {user.lastLoginAt ? formatInstant(user.lastLoginAt) : "nunca"}.
          </>
        }
        actions={
          <>
            <StatusBadge label={status.label} tone={status.tone} />
            <Badge variant={user.twoFactorEnabled ? "success" : "outline"}>
              2FA {user.twoFactorEnabled ? "activo" : "inactivo"}
            </Badge>
            <Button asChild variant="outline">
              <Link href="/admin/usuarios">Volver al listado</Link>
            </Button>
          </>
        }
      />

      {user.lockedUntil ? (
        <Alert variant="warning">
          <AlertTitle>Cuenta bloqueada temporalmente</AlertTitle>
          <AlertDescription>
            El bloqueo por intentos fallidos vence el {formatInstant(user.lockedUntil)}.
            {user.failedLoginCount > 0
              ? ` Intentos fallidos registrados: ${user.failedLoginCount}.`
              : ""}
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <div className="space-y-6">
          {canManage ? (
            <UserRolesForm
              userId={user.id}
              roleOptions={roleOptions.map((role) => ({
                key: role.key,
                name: role.name,
                description: role.description,
              }))}
              currentRoles={user.roles}
              canManageSuperadmin={canManageRoles}
              isSelf={isSelf}
            />
          ) : (
            <Card>
              <CardHeader>
                <CardTitle className="text-h4">Roles</CardTitle>
                <CardDescription>
                  No tienes permiso para modificar roles de usuarios.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="flex flex-wrap gap-1">
                  {user.roles.map((role) => (
                    <Badge key={role} variant="secondary">
                      {roleLabel(role)}
                    </Badge>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle className="text-h4">Sesiones activas</CardTitle>
              <CardDescription>
                {sessions.length} sesión(es) válidas. Revocar una sesión invalida el
                JWT asociado de inmediato.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {sessions.length === 0 ? (
                <p className="text-small text-muted-foreground">
                  Este usuario no tiene sesiones activas.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead scope="col">Creada</TableHead>
                      <TableHead scope="col">Último uso</TableHead>
                      <TableHead scope="col">Expira</TableHead>
                      <TableHead scope="col">Cliente</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sessions.map((session) => (
                      <TableRow key={session.id}>
                        <TableCell className="whitespace-nowrap text-small">
                          {formatInstant(session.createdAt)}
                          {session.current ? (
                            <Badge variant="info" className="ml-2">
                              Actual
                            </Badge>
                          ) : null}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-small">
                          {session.lastSeenAt ? formatInstant(session.lastSeenAt) : "—"}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-small">
                          {formatInstant(session.expires)}
                        </TableCell>
                        <TableCell className="max-w-64 truncate text-caption text-muted-foreground">
                          {session.userAgent ?? "—"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-h4">Acciones</CardTitle>
            <CardDescription>
              Operaciones sensibles; todas quedan auditadas con tu usuario como
              actor.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {canManage ? (
              <UserAdminActions
                userId={user.id}
                status={user.status}
                isSelf={isSelf}
                activeSessions={user.activeSessions}
              />
            ) : (
              <p className="text-small text-muted-foreground">
                Necesitas el permiso «Gestionar usuarios» para suspender la cuenta o
                revocar sus sesiones.
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
