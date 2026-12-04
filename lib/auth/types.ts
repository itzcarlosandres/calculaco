import type { Prisma, User } from "@prisma/client";

import {
  isPermissionKey,
  permissionsForRoles,
  ROLE_KEYS,
  type PermissionKey,
  type RoleKey,
} from "@/lib/permissions";

/**
 * Tipos y utilidades compartidas por la capa de autenticación.
 *
 * Solo los importa el servidor: `AUTH_USER_INCLUDE` es un `Prisma.UserInclude`
 * que trae roles y permisos en una sola consulta.
 */

/** `true` si la cadena es una clave de rol del sistema. */
export function isRoleKey(value: string): value is RoleKey {
  return (ROLE_KEYS as readonly string[]).includes(value);
}

/** Normaliza el correo para comparaciones y almacenamiento. */
export function normalizeEmail(value: unknown): string {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

/** Include de Prisma con los roles y permisos del usuario. */
export const AUTH_USER_INCLUDE = {
  roles: {
    include: {
      role: {
        include: {
          permissions: {
            include: {
              permission: { select: { key: true } },
            },
          },
        },
      },
    },
  },
} satisfies Prisma.UserInclude;

/** Usuario de Prisma con roles y permisos cargados. */
export type AuthDbUser = User & {
  roles: Array<{
    role: {
      key: string;
      permissions: Array<{ permission: { key: string } }>;
    };
  }>;
};

/** Roles del sistema que tiene el usuario (se ignoran claves desconocidas). */
export function rolesOfUser(user: Pick<AuthDbUser, "roles">): RoleKey[] {
  const roles = new Set<RoleKey>();
  for (const userRole of user.roles) {
    if (isRoleKey(userRole.role.key)) roles.add(userRole.role.key);
  }
  return [...roles];
}

/**
 * Permisos efectivos del usuario.
 *
 * Fuente de verdad por rol: las filas `RolePermission` de la base de datos
 * (permiten que el panel administre permisos sin recompilar). Si un rol todavía
 * no tiene filas —por ejemplo antes de ejecutar el seed— se usan los permisos
 * del catálogo estático `ROLE_DEFINITIONS` de `lib/permissions.ts`.
 * Los permisos de todos los roles se unen.
 */
export function permissionsOfUser(
  user: Pick<AuthDbUser, "roles">,
): PermissionKey[] {
  const roles = rolesOfUser(user);
  const effective = new Set<PermissionKey>();

  const rolesWithDbPermissions = new Set<string>();
  for (const userRole of user.roles) {
    const dbPermissions = userRole.role.permissions
      .map((rolePermission) => rolePermission.permission.key)
      .filter(isPermissionKey);

    if (dbPermissions.length > 0) {
      rolesWithDbPermissions.add(userRole.role.key);
      for (const permission of dbPermissions) effective.add(permission);
    }
  }

  const rolesWithoutDbPermissions = roles.filter(
    (role) => !rolesWithDbPermissions.has(role),
  );
  for (const permission of permissionsForRoles(rolesWithoutDbPermissions)) {
    effective.add(permission);
  }

  return [...effective];
}
