"use server";

import { randomInt } from "node:crypto";
import { revalidatePath } from "next/cache";

import {
  ADMIN_AUDIT_ACTIONS,
  currentAuditContext,
  writeAuditLog,
} from "@/features/admin/lib/audit";
import {
  actionFailure,
  actionSuccess,
  failureFromError,
  validationFailure,
  type AdminActionResult,
} from "@/features/admin/lib/action-result";
import { assertPermission } from "@/lib/auth/session";
import { hashPassword } from "@/lib/crypto";
import { prisma } from "@/lib/db";
import type { RoleKey } from "@/lib/permissions";

import { isEmailTaken } from "./queries";
import {
  createUserSchema,
  userRolesSchema,
  type CreateUserValues,
  type UserRolesValues,
} from "./schemas";

/**
 * Server Actions de usuarios.
 *
 * Reglas de seguridad:
 * - Crear un usuario con contraseña temporal segura; se devuelve UNA sola vez.
 * - Otorgar o quitar el rol SUPERADMIN exige `role.manage`.
 * - Nadie puede suspenderse a sí mismo ni quitarse su propio SUPERADMIN.
 * - Suspender o revocar sesiones invalida las filas `Session` en la misma
 *   transacción; el JWT deja de servir de inmediato.
 */

const PASSWORD_ALPHABET =
  "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*+-_";

/** Contraseña temporal de 16 caracteres (~100 bits de entropía). */
function generateTemporaryPassword(length = 16): string {
  let password = "";
  for (let index = 0; index < length; index += 1) {
    password += PASSWORD_ALPHABET[randomInt(PASSWORD_ALPHABET.length)];
  }
  return password;
}

function userSnapshot(row: {
  id: string;
  email: string;
  name: string;
  status: string;
  roles: string[];
}): Record<string, unknown> {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    status: row.status,
    roles: row.roles,
  };
}

async function resolveRoles(keys: readonly RoleKey[]) {
  return prisma.role.findMany({
    where: { key: { in: [...new Set(keys)] } },
    select: { id: true, key: true },
  });
}

export async function createUserAction(
  values: CreateUserValues,
): Promise<AdminActionResult<{ id: string; temporaryPassword: string }>> {
  try {
    const actor = await assertPermission("user.manage");

    const parsed = createUserSchema.safeParse(values);
    if (!parsed.success) return validationFailure(parsed.error);
    const data = parsed.data;

    if (data.roles.includes("SUPERADMIN")) {
      await assertPermission("role.manage");
    }

    if (await isEmailTaken(data.email)) {
      return actionFailure("Ese correo ya está registrado.", {
        email: ["Ya existe una cuenta con este correo."],
      });
    }

    const roles = await resolveRoles(data.roles);
    if (roles.length !== new Set(data.roles).size) {
      return actionFailure("Algún rol seleccionado no existe en la base de datos.", {
        roles: ["Actualiza la página y vuelve a seleccionar los roles."],
      });
    }

    const temporaryPassword = generateTemporaryPassword();
    const passwordHash = await hashPassword(temporaryPassword);
    const context = await currentAuditContext();

    const created = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          name: data.name,
          email: data.email,
          passwordHash,
          status: "ACTIVE",
          emailVerified: new Date(),
        },
      });

      await tx.userRole.createMany({
        data: roles.map((role) => ({ userId: user.id, roleId: role.id })),
      });

      await writeAuditLog(tx, {
        actor,
        action: ADMIN_AUDIT_ACTIONS.userCreate,
        resourceType: "User",
        resourceId: user.id,
        after: {
          ...userSnapshot({
            id: user.id,
            email: user.email,
            name: user.name,
            status: user.status,
            roles: roles.map((role) => role.key),
          }),
          temporaryPasswordIssued: true,
        },
        context,
      });

      return user;
    });

    revalidatePath("/admin/usuarios");
    revalidatePath("/admin/auditoria");

    return actionSuccess("Usuario creado. Copia la contraseña temporal: se muestra una sola vez.", {
      id: created.id,
      temporaryPassword,
    });
  } catch (error) {
    return failureFromError(error, "createUser");
  }
}

export async function updateUserRolesAction(
  userId: string,
  values: UserRolesValues,
): Promise<AdminActionResult<null>> {
  try {
    const actor = await assertPermission("user.manage");

    if (!userId) return actionFailure("El usuario indicado no es válido.");

    const parsed = userRolesSchema.safeParse(values);
    if (!parsed.success) return validationFailure(parsed.error);

    const target = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        status: true,
        roles: { select: { role: { select: { key: true } } } },
      },
    });
    if (!target) return actionFailure("El usuario no existe.");

    const currentRoles = target.roles.map((userRole) => userRole.role.key);
    const removesSuperadmin =
      currentRoles.includes("SUPERADMIN") && !parsed.data.roles.includes("SUPERADMIN");
    const grantsSuperadmin =
      parsed.data.roles.includes("SUPERADMIN") && !currentRoles.includes("SUPERADMIN");

    if (grantsSuperadmin || removesSuperadmin) {
      await assertPermission("role.manage");
    }

    if (target.id === actor.id && removesSuperadmin) {
      return actionFailure(
        "No puedes quitarte tu propio rol de Superadministrador (evita dejar el sistema sin acceso total).",
      );
    }

    const roles = await resolveRoles(parsed.data.roles);
    if (roles.length !== new Set(parsed.data.roles).size) {
      return actionFailure("Algún rol seleccionado no existe en la base de datos.");
    }

    const context = await currentAuditContext();

    await prisma.$transaction(async (tx) => {
      await tx.userRole.deleteMany({ where: { userId } });
      await tx.userRole.createMany({
        data: roles.map((role) => ({ userId, roleId: role.id })),
      });

      await writeAuditLog(tx, {
        actor,
        action: ADMIN_AUDIT_ACTIONS.userRolesUpdate,
        resourceType: "User",
        resourceId: userId,
        before: userSnapshot({ ...target, roles: currentRoles }),
        after: userSnapshot({
          id: target.id,
          name: target.name,
          email: target.email,
          status: target.status,
          roles: roles.map((role) => role.key),
        }),
        context,
      });
    });

    revalidatePath("/admin/usuarios");
    revalidatePath(`/admin/usuarios/${userId}`);
    revalidatePath("/admin/auditoria");

    return actionSuccess("Roles actualizados.");
  } catch (error) {
    return failureFromError(error, "updateUserRoles");
  }
}

export async function setUserStatusAction(
  userId: string,
  nextStatus: "ACTIVE" | "SUSPENDED",
): Promise<AdminActionResult<null>> {
  try {
    const actor = await assertPermission("user.manage");

    if (!userId) return actionFailure("El usuario indicado no es válido.");
    if (nextStatus !== "ACTIVE" && nextStatus !== "SUSPENDED") {
      return actionFailure("Estado no válido.");
    }
    if (userId === actor.id && nextStatus === "SUSPENDED") {
      return actionFailure("No puedes suspender tu propia cuenta.");
    }

    const target = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, email: true, status: true },
    });
    if (!target) return actionFailure("El usuario no existe.");

    const context = await currentAuditContext();
    let revoked = 0;

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: {
          status: nextStatus,
          ...(nextStatus === "SUSPENDED"
            ? { failedLoginCount: 0, lockedUntil: null }
            : {}),
        },
      });

      if (nextStatus === "SUSPENDED") {
        const result = await tx.session.updateMany({
          where: { userId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        revoked = result.count;
      }

      await writeAuditLog(tx, {
        actor,
        action: ADMIN_AUDIT_ACTIONS.userStatusUpdate,
        resourceType: "User",
        resourceId: userId,
        before: {
          id: target.id,
          email: target.email,
          name: target.name,
          status: target.status,
        },
        after: {
          id: target.id,
          email: target.email,
          name: target.name,
          status: nextStatus,
          revokedSessions: revoked,
        },
        context,
      });
    });

    revalidatePath("/admin/usuarios");
    revalidatePath(`/admin/usuarios/${userId}`);
    revalidatePath("/admin/auditoria");

    return actionSuccess(
      nextStatus === "SUSPENDED"
        ? `Usuario suspendido. Sesiones revocadas: ${revoked}.`
        : "Usuario reactivado. Podrá iniciar sesión de nuevo.",
    );
  } catch (error) {
    return failureFromError(error, "setUserStatus");
  }
}

export async function revokeUserSessionsAction(
  userId: string,
): Promise<AdminActionResult<{ revoked: number }>> {
  try {
    const actor = await assertPermission("user.manage");

    if (!userId) return actionFailure("El usuario indicado no es válido.");

    const target = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, status: true, roles: { select: { role: { select: { key: true } } } } },
    });
    if (!target) return actionFailure("El usuario no existe.");

    const context = await currentAuditContext();
    // Si un administrador revoca sus propias sesiones, conserva la actual para
    // no expulsarse a sí mismo de la pantalla en la que está trabajando.
    const exceptSessionId = target.id === actor.id ? actor.sessionId : undefined;

    const revoked = await prisma.$transaction(async (tx) => {
      const result = await tx.session.updateMany({
        where: {
          userId,
          revokedAt: null,
          ...(exceptSessionId ? { id: { not: exceptSessionId } } : {}),
        },
        data: { revokedAt: new Date() },
      });

      await writeAuditLog(tx, {
        actor,
        action: ADMIN_AUDIT_ACTIONS.userSessionsRevoked,
        resourceType: "User",
        resourceId: userId,
        after: {
          userId,
          email: target.email,
          revoked: result.count,
          keptCurrentSession: Boolean(exceptSessionId),
        },
        context,
      });

      return result.count;
    });

    revalidatePath(`/admin/usuarios/${userId}`);
    revalidatePath("/admin/auditoria");

    return actionSuccess(`Sesiones revocadas: ${revoked}.`, { revoked });
  } catch (error) {
    return failureFromError(error, "revokeUserSessions");
  }
}
