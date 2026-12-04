import {
  applyMenuItemOrders,
  createMenuItemRow,
  createMenuRow,
  deleteMenuItemRow,
  deleteMenuRow,
  findMenuById,
  findMenuItemById,
  findMenuItemsByMenu,
  findMenusForAdmin,
  findMenuByKey,
  runInTransaction,
  updateMenuItemRow,
  updateMenuRow,
  writeAuditLog,
  type AdminMenuWithItems,
  type ContentActor,
} from "@/repositories/content-admin.repository";
import { computeReorder } from "@/features/admin/menus/lib/order";
import {
  MENU_LOCATIONS,
  MENU_LOCATION_LABELS,
  type MenuLocationValue,
} from "@/features/admin/menus/lib/locations";
import { isInternalPath } from "@/features/admin/redirects/lib/paths";
import type { ServiceResult } from "@/services/article";

/**
 * Servicio de menús de navegación.
 *
 * - Un menú se identifica por `key` (contrato del sitio) y se ubica en una
 *   `location` (HEADER, FOOTER, FOOTER_LEGAL, MOBILE).
 * - Los ítems admiten un nivel de anidación (`parentId` de un ítem raíz) y se
 *   ordenan con un entero `order` dentro de su grupo.
 * - Las URL deben ser rutas internas del sitio: el menú no es un atajo para
 *   enlaces externos arbitrarios.
 */

export { MENU_LOCATIONS, MENU_LOCATION_LABELS };
export type { MenuLocationValue };

export async function listMenus(): Promise<AdminMenuWithItems[]> {
  return findMenusForAdmin();
}

export async function getMenu(id: string): Promise<AdminMenuWithItems | null> {
  return findMenuById(id);
}

export type MenuWriteInput = {
  key: string;
  name: string;
  location: MenuLocationValue;
  isActive: boolean;
};

function validateMenu(input: MenuWriteInput): string | null {
  const key = input.key.trim();
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(key)) {
    return "La clave del menú debe ser un identificador como «header-main» (minúsculas y guiones).";
  }
  if (input.name.trim().length < 2) return "El nombre del menú es obligatorio.";
  if (input.name.trim().length > 80) return "El nombre no puede superar 80 caracteres.";
  if (!MENU_LOCATIONS.includes(input.location)) return "La ubicación no es válida.";
  return null;
}

export async function createMenu(
  actor: ContentActor,
  input: MenuWriteInput,
): Promise<ServiceResult<{ id: string }>> {
  const validationError = validateMenu(input);
  if (validationError) return { ok: false, message: validationError };

  const key = input.key.trim();
  const existing = await findMenuByKey(key);
  if (existing) {
    return { ok: false, message: `Ya existe un menú con la clave «${key}».` };
  }

  const created = await runInTransaction(async (tx) => {
    const menu = await createMenuRow(tx, {
      key,
      name: input.name.trim(),
      location: input.location,
      isActive: input.isActive,
    });
    await writeAuditLog(tx, {
      actor,
      action: "menu.create",
      resourceType: "Menu",
      resourceId: menu.id,
      after: { key, name: input.name.trim(), location: input.location },
    });
    return menu;
  });

  return { ok: true, data: created };
}

export async function updateMenu(
  actor: ContentActor,
  menuId: string,
  input: MenuWriteInput,
): Promise<ServiceResult<{ id: string }>> {
  const current = await findMenuById(menuId);
  if (!current) return { ok: false, message: "El menú no existe." };

  const validationError = validateMenu(input);
  if (validationError) return { ok: false, message: validationError };

  const key = input.key.trim();
  const existing = await findMenuByKey(key, menuId);
  if (existing) {
    return { ok: false, message: `Ya existe otro menú con la clave «${key}».` };
  }

  await runInTransaction(async (tx) => {
    await updateMenuRow(tx, menuId, {
      key,
      name: input.name.trim(),
      location: input.location,
      isActive: input.isActive,
    });
    await writeAuditLog(tx, {
      actor,
      action: "menu.update",
      resourceType: "Menu",
      resourceId: menuId,
      before: {
        key: current.key,
        name: current.name,
        location: current.location,
        isActive: current.isActive,
      },
      after: { key, name: input.name.trim(), location: input.location, isActive: input.isActive },
    });
  });

  return { ok: true, data: { id: menuId } };
}

export async function deleteMenu(
  actor: ContentActor,
  menuId: string,
): Promise<ServiceResult<{ id: string }>> {
  const current = await findMenuById(menuId);
  if (!current) return { ok: false, message: "El menú no existe." };

  await runInTransaction(async (tx) => {
    await deleteMenuRow(tx, menuId);
    await writeAuditLog(tx, {
      actor,
      action: "menu.delete",
      resourceType: "Menu",
      resourceId: menuId,
      before: {
        key: current.key,
        name: current.name,
        location: current.location,
        itemCount: current.items.length,
      },
    });
  });

  return { ok: true, data: { id: menuId } };
}

// ---------------------------------------------------------------------------
// Ítems
// ---------------------------------------------------------------------------

export type MenuItemWriteInput = {
  menuId: string;
  parentId: string | null;
  label: string;
  url: string;
  icon: string;
  openInNewTab: boolean;
  isActive: boolean;
};

function validateMenuItem(input: MenuItemWriteInput): string | null {
  const label = input.label.trim();
  if (label.length < 2) return "La etiqueta del ítem es obligatoria.";
  if (label.length > 60) return "La etiqueta no puede superar 60 caracteres.";

  const url = input.url.trim();
  if (!isInternalPath(url)) {
    return "La URL del ítem debe ser una ruta interna que empiece por «/» (por ejemplo /calculadoras).";
  }
  if (input.icon.length > 40) return "El icono no puede superar 40 caracteres.";
  return null;
}

export async function createMenuItem(
  actor: ContentActor,
  input: MenuItemWriteInput,
): Promise<ServiceResult<{ id: string }>> {
  const menu = await findMenuById(input.menuId);
  if (!menu) return { ok: false, message: "El menú no existe." };

  const validationError = validateMenuItem(input);
  if (validationError) return { ok: false, message: validationError };

  const parentError = await validateParent(input.menuId, input.parentId, null);
  if (parentError) return { ok: false, message: parentError };

  const siblings = menu.items.filter(
    (item) => (item.parentId ?? null) === (input.parentId ?? null),
  );
  const nextOrder = siblings.reduce((max, item) => Math.max(max, item.order), -1) + 1;

  const created = await runInTransaction(async (tx) => {
    const item = await createMenuItemRow(tx, {
      menuId: input.menuId,
      parentId: input.parentId,
      label: input.label.trim(),
      url: input.url.trim(),
      icon: input.icon.trim() || null,
      order: nextOrder,
      isActive: input.isActive,
      openInNewTab: input.openInNewTab || /^https?:\/\//i.test(input.url.trim()),
    });
    await writeAuditLog(tx, {
      actor,
      action: "menu.item.create",
      resourceType: "Menu",
      resourceId: input.menuId,
      after: {
        itemId: item.id,
        label: input.label.trim(),
        url: input.url.trim(),
        parentId: input.parentId,
        order: nextOrder,
      },
    });
    return item;
  });

  return { ok: true, data: created };
}

export async function updateMenuItem(
  actor: ContentActor,
  itemId: string,
  input: MenuItemWriteInput,
): Promise<ServiceResult<{ id: string }>> {
  const current = await findMenuItemById(itemId);
  if (!current) return { ok: false, message: "El ítem no existe." };
  if (current.menuId !== input.menuId) {
    return { ok: false, message: "El ítem no pertenece a ese menú." };
  }

  const validationError = validateMenuItem(input);
  if (validationError) return { ok: false, message: validationError };

  const parentError = await validateParent(input.menuId, input.parentId, itemId);
  if (parentError) return { ok: false, message: parentError };

  await runInTransaction(async (tx) => {
    await updateMenuItemRow(tx, itemId, {
      parentId: input.parentId,
      label: input.label.trim(),
      url: input.url.trim(),
      icon: input.icon.trim() || null,
      isActive: input.isActive,
      openInNewTab: input.openInNewTab || /^https?:\/\//i.test(input.url.trim()),
    });
    await writeAuditLog(tx, {
      actor,
      action: "menu.item.update",
      resourceType: "Menu",
      resourceId: input.menuId,
      before: {
        itemId,
        label: current.label,
        url: current.url,
        parentId: current.parentId,
        isActive: current.isActive,
      },
      after: {
        itemId,
        label: input.label.trim(),
        url: input.url.trim(),
        parentId: input.parentId,
        isActive: input.isActive,
      },
    });
  });

  return { ok: true, data: { id: itemId } };
}

export async function deleteMenuItem(
  actor: ContentActor,
  itemId: string,
): Promise<ServiceResult<{ id: string }>> {
  const current = await findMenuItemById(itemId);
  if (!current) return { ok: false, message: "El ítem no existe." };

  await runInTransaction(async (tx) => {
    await deleteMenuItemRow(tx, itemId);
    await writeAuditLog(tx, {
      actor,
      action: "menu.item.delete",
      resourceType: "Menu",
      resourceId: current.menuId,
      before: { itemId, label: current.label, url: current.url },
    });
  });

  return { ok: true, data: { id: itemId } };
}

/** Sube o baja un ítem dentro de su grupo (mismo `parentId`). */
export async function moveMenuItem(
  actor: ContentActor,
  itemId: string,
  direction: "up" | "down",
): Promise<ServiceResult<{ id: string }>> {
  const current = await findMenuItemById(itemId);
  if (!current) return { ok: false, message: "El ítem no existe." };

  const siblings = (await findMenuItemsByMenu(current.menuId)).filter(
    (item) => (item.parentId ?? null) === (current.parentId ?? null),
  );
  const pairs = computeReorder(siblings, itemId, direction);
  if (!pairs) {
    return {
      ok: false,
      message:
        direction === "up"
          ? "El ítem ya está primero de su grupo."
          : "El ítem ya está último de su grupo.",
    };
  }

  await runInTransaction(async (tx) => {
    await applyMenuItemOrders(tx, pairs);
    await writeAuditLog(tx, {
      actor,
      action: "menu.item.reorder",
      resourceType: "Menu",
      resourceId: current.menuId,
      before: { itemId, direction, pairs: null },
      after: { itemId, direction, pairs },
    });
  });

  return { ok: true, data: { id: itemId } };
}

async function validateParent(
  menuId: string,
  parentId: string | null,
  itemId: string | null,
): Promise<string | null> {
  if (!parentId) return null;
  if (itemId && parentId === itemId) {
    return "Un ítem no puede ser su propio padre.";
  }
  const parent = await findMenuItemById(parentId);
  if (!parent || parent.menuId !== menuId) {
    return "El ítem padre debe pertenecer al mismo menú.";
  }
  if (parent.parentId) {
    return "Solo se admite un nivel de anidación: el padre debe ser un ítem raíz.";
  }
  return null;
}
