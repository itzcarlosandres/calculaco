"use server";

import { revalidatePath } from "next/cache";

import {
  actionFailure,
  actionSuccess,
  failureFromError,
  validationFailure,
  type AdminActionResult,
} from "@/features/admin/lib/action-result";
import {
  menuFormSchema,
  menuIdSchema,
  menuItemFormSchema,
  menuItemIdSchema,
  type MenuFormValues,
  type MenuItemFormValues,
} from "@/features/admin/menus/schemas";
import { getRequestContext } from "@/lib/auth/request-context";
import { assertPermission } from "@/lib/auth/session";
import type { ContentActor } from "@/repositories/content-admin.repository";
import {
  createMenu,
  createMenuItem,
  deleteMenu,
  deleteMenuItem,
  moveMenuItem,
  updateMenu,
  updateMenuItem,
} from "@/services/menu";

/**
 * Server Actions de menús.
 *
 * Cada guardado invalida `/` (el header y el footer se renderizan en el layout
 * público y consumen los menús). Los movimientos de orden se persisten en una
 * transacción y quedan auditados.
 */

async function currentActor(user: {
  id: string;
  email: string;
}): Promise<ContentActor> {
  const context = await getRequestContext();
  return {
    id: user.id,
    email: user.email,
    ipHash: context.ipHash,
    userAgent: context.userAgent,
  };
}

function revalidateMenus(): void {
  revalidatePath("/");
  revalidatePath("/admin/menus");
}

export async function createMenuAction(
  values: MenuFormValues,
): Promise<AdminActionResult<{ id: string }>> {
  try {
    const user = await assertPermission("menu.manage");
    const parsed = menuFormSchema.safeParse(values);
    if (!parsed.success) return validationFailure(parsed.error);

    const actor = await currentActor(user);
    const result = await createMenu(actor, parsed.data);
    if (!result.ok) return actionFailure(result.message);

    revalidateMenus();
    return actionSuccess("Menú creado.", result.data);
  } catch (error) {
    return failureFromError(error, "createMenuAction");
  }
}

export async function updateMenuAction(
  menuId: string,
  values: MenuFormValues,
): Promise<AdminActionResult<{ id: string }>> {
  try {
    const user = await assertPermission("menu.manage");
    const idParsed = menuIdSchema.safeParse({ id: menuId });
    if (!idParsed.success) return validationFailure(idParsed.error);

    const parsed = menuFormSchema.safeParse(values);
    if (!parsed.success) return validationFailure(parsed.error);

    const actor = await currentActor(user);
    const result = await updateMenu(actor, idParsed.data.id, parsed.data);
    if (!result.ok) return actionFailure(result.message);

    revalidateMenus();
    revalidatePath(`/admin/menus/${idParsed.data.id}`);
    return actionSuccess("Menú actualizado.", result.data);
  } catch (error) {
    return failureFromError(error, "updateMenuAction");
  }
}

export async function deleteMenuAction(
  menuId: string,
): Promise<AdminActionResult<{ id: string }>> {
  try {
    const user = await assertPermission("menu.manage");
    const parsed = menuIdSchema.safeParse({ id: menuId });
    if (!parsed.success) return validationFailure(parsed.error);

    const actor = await currentActor(user);
    const result = await deleteMenu(actor, parsed.data.id);
    if (!result.ok) return actionFailure(result.message);

    revalidateMenus();
    return actionSuccess("Menú eliminado junto con sus ítems.", result.data);
  } catch (error) {
    return failureFromError(error, "deleteMenuAction");
  }
}

export async function createMenuItemAction(
  values: MenuItemFormValues,
): Promise<AdminActionResult<{ id: string }>> {
  try {
    const user = await assertPermission("menu.manage");
    const parsed = menuItemFormSchema.safeParse(values);
    if (!parsed.success) return validationFailure(parsed.error);

    const actor = await currentActor(user);
    const result = await createMenuItem(actor, {
      ...parsed.data,
      parentId: parsed.data.parentId === "" ? null : parsed.data.parentId,
    });
    if (!result.ok) return actionFailure(result.message);

    revalidateMenus();
    revalidatePath(`/admin/menus/${parsed.data.menuId}`);
    return actionSuccess("Ítem añadido al menú.", result.data);
  } catch (error) {
    return failureFromError(error, "createMenuItemAction");
  }
}

export async function updateMenuItemAction(
  itemId: string,
  values: MenuItemFormValues,
): Promise<AdminActionResult<{ id: string }>> {
  try {
    const user = await assertPermission("menu.manage");
    const idParsed = menuItemIdSchema.safeParse({ id: itemId });
    if (!idParsed.success) return validationFailure(idParsed.error);

    const parsed = menuItemFormSchema.safeParse(values);
    if (!parsed.success) return validationFailure(parsed.error);

    const actor = await currentActor(user);
    const result = await updateMenuItem(actor, idParsed.data.id, {
      ...parsed.data,
      parentId: parsed.data.parentId === "" ? null : parsed.data.parentId,
    });
    if (!result.ok) return actionFailure(result.message);

    revalidateMenus();
    revalidatePath(`/admin/menus/${parsed.data.menuId}`);
    return actionSuccess("Ítem actualizado.", result.data);
  } catch (error) {
    return failureFromError(error, "updateMenuItemAction");
  }
}

export async function deleteMenuItemAction(
  itemId: string,
): Promise<AdminActionResult<{ id: string }>> {
  try {
    const user = await assertPermission("menu.manage");
    const parsed = menuItemIdSchema.safeParse({ id: itemId });
    if (!parsed.success) return validationFailure(parsed.error);

    const actor = await currentActor(user);
    const result = await deleteMenuItem(actor, parsed.data.id);
    if (!result.ok) return actionFailure(result.message);

    revalidateMenus();
    return actionSuccess("Ítem eliminado.", result.data);
  } catch (error) {
    return failureFromError(error, "deleteMenuItemAction");
  }
}

export async function moveMenuItemAction(
  itemId: string,
  direction: "up" | "down",
): Promise<AdminActionResult<{ id: string }>> {
  try {
    const user = await assertPermission("menu.manage");
    const parsed = menuItemIdSchema.safeParse({ id: itemId });
    if (!parsed.success) return validationFailure(parsed.error);
    if (direction !== "up" && direction !== "down") {
      return actionFailure("La dirección indicada no es válida.");
    }

    const actor = await currentActor(user);
    const result = await moveMenuItem(actor, parsed.data.id, direction);
    if (!result.ok) return actionFailure(result.message);

    revalidateMenus();
    return actionSuccess("Orden actualizado.", result.data);
  } catch (error) {
    return failureFromError(error, "moveMenuItemAction");
  }
}
