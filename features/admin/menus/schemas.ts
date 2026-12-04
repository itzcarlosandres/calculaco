import { z } from "zod";

import { MENU_LOCATIONS } from "@/features/admin/menus/lib/locations";
import { isInternalPath } from "@/features/admin/redirects/lib/paths";

/** Esquemas de menús e ítems de navegación. */

export const menuFormSchema = z.object({
  key: z
    .string()
    .trim()
    .min(2, "La clave es obligatoria.")
    .max(60, "La clave no puede superar 60 caracteres.")
    .regex(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      "Usa minúsculas, números y guiones (por ejemplo header-main).",
    ),
  name: z
    .string()
    .trim()
    .min(2, "El nombre es obligatorio.")
    .max(80, "El nombre no puede superar 80 caracteres."),
  location: z.enum(MENU_LOCATIONS, { error: "Selecciona una ubicación válida." }),
  isActive: z.boolean(),
});

export type MenuFormValues = z.infer<typeof menuFormSchema>;

export const menuItemFormSchema = z.object({
  menuId: z.string().trim().min(1, "Falta el menú."),
  parentId: z.string().trim().max(40),
  label: z
    .string()
    .trim()
    .min(2, "La etiqueta es obligatoria.")
    .max(60, "La etiqueta no puede superar 60 caracteres."),
  url: z
    .string()
    .trim()
    .min(1, "La URL es obligatoria.")
    .max(512, "La URL es demasiado larga.")
    .refine(
      (value) => isInternalPath(value),
      "Usa una ruta interna que empiece por «/» (por ejemplo /calculadoras).",
    ),
  icon: z.string().trim().max(40, "El icono no puede superar 40 caracteres."),
  openInNewTab: z.boolean(),
  isActive: z.boolean(),
});

export type MenuItemFormValues = z.infer<typeof menuItemFormSchema>;

export const menuIdSchema = z.object({
  id: z.string().trim().min(1, "Falta el identificador del menú."),
});

export const menuItemIdSchema = z.object({
  id: z.string().trim().min(1, "Falta el identificador del ítem."),
});
