import type { Metadata } from "next";

import { AdminPageHeader } from "@/features/admin/components/page-header";
import { CreateUserForm } from "@/features/admin/users/components/create-user-form";
import { listAdminRoles } from "@/features/admin/users/queries";
import { requireAdminPermission } from "@/features/admin/lib/guard";

export const metadata: Metadata = {
  title: "Nuevo usuario",
};

export default async function NewUserPage() {
  await requireAdminPermission("user.manage");
  const roles = await listAdminRoles();

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Nuevo usuario"
        eyebrow="Sistema"
        description="Crea una cuenta con una contraseña temporal segura. Se muestra una sola vez y no queda almacenada en claro."
      />
      <CreateUserForm
        roleOptions={roles.map((role) => ({
          key: role.key,
          name: role.name,
          description: role.description,
        }))}
      />
    </div>
  );
}
