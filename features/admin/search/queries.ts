import { prisma } from "@/lib/db";
import { hasPermission, type PermissionKey } from "@/lib/permissions";
import { settle } from "@/lib/utils";
import type { SessionUser } from "@/types/auth";

/**
 * Búsqueda transversal del panel (topbar → `/admin/buscar`).
 *
 * Solo consulta los recursos cuyo permiso tiene el usuario. Los resultados
 * enlazan a la vista de edición correspondiente; nunca exponen datos de
 * secciones no autorizadas.
 */

export type AdminSearchGroupKey =
  | "calculadoras"
  | "categorias"
  | "parametros"
  | "usuarios"
  | "secciones";

export type AdminSearchResult = {
  key: string;
  title: string;
  description?: string;
  href: string;
  /** `true` si el enlace sale del panel (vista pública). */
  external?: boolean;
};

export type AdminSearchGroup = {
  key: AdminSearchGroupKey;
  label: string;
  results: AdminSearchResult[];
};

const LIMIT = 5;

function can(user: SessionUser, permission: PermissionKey): boolean {
  return hasPermission(user.permissions, permission);
}

export async function searchAdmin(
  query: string,
  user: SessionUser,
): Promise<AdminSearchGroup[]> {
  const q = query.trim();
  if (q.length < 2) return [];

  const [calculators, categories, parameters, users] = await Promise.all([
    can(user, "calculator.view")
      ? settle(
          prisma.calculator.findMany({
            where: {
              deletedAt: null,
              OR: [
                { name: { contains: q, mode: "insensitive" } },
                { slug: { contains: q, mode: "insensitive" } },
              ],
            },
            take: LIMIT,
            orderBy: { name: "asc" },
            select: { id: true, name: true, slug: true, status: true },
          }),
        )
      : Promise.resolve({ ok: true as const, value: [] }),
    can(user, "category.manage")
      ? settle(
          prisma.category.findMany({
            where: {
              OR: [
                { name: { contains: q, mode: "insensitive" } },
                { slug: { contains: q, mode: "insensitive" } },
              ],
            },
            take: LIMIT,
            orderBy: { order: "asc" },
            select: { id: true, name: true, slug: true, kind: true },
          }),
        )
      : Promise.resolve({ ok: true as const, value: [] }),
    can(user, "param.view")
      ? settle(
          prisma.legalParameter.findMany({
            where: {
              OR: [
                { key: { contains: q, mode: "insensitive" } },
                { label: { contains: q, mode: "insensitive" } },
              ],
            },
            take: LIMIT,
            orderBy: { sortOrder: "asc" },
            select: { key: true, label: true, category: true },
          }),
        )
      : Promise.resolve({ ok: true as const, value: [] }),
    can(user, "user.view")
      ? settle(
          prisma.user.findMany({
            where: {
              OR: [
                { name: { contains: q, mode: "insensitive" } },
                { email: { contains: q, mode: "insensitive" } },
              ],
            },
            take: LIMIT,
            orderBy: { name: "asc" },
            select: { id: true, name: true, email: true, status: true },
          }),
        )
      : Promise.resolve({ ok: true as const, value: [] }),
  ]);

  const groups: AdminSearchGroup[] = [];

  if (calculators.ok && calculators.value.length > 0) {
    groups.push({
      key: "calculadoras",
      label: "Calculadoras",
      results: calculators.value.map((row) => ({
        key: `calculator-${row.id}`,
        title: row.name,
        description: `${row.slug} · ${row.status}`,
        href: `/admin/calculadoras/${row.id}`,
      })),
    });
  }

  if (categories.ok && categories.value.length > 0) {
    groups.push({
      key: "categorias",
      label: "Categorías",
      results: categories.value.map((row) => ({
        key: `category-${row.id}`,
        title: row.name,
        description: `${row.slug} · ${row.kind}`,
        href: `/admin/categorias/${row.id}`,
      })),
    });
  }

  if (parameters.ok && parameters.value.length > 0) {
    groups.push({
      key: "parametros",
      label: "Parámetros legales",
      results: parameters.value.map((row) => ({
        key: `parameter-${row.key}`,
        title: row.label,
        description: `${row.key} · ${row.category}`,
        href: `/admin/parametros-legales/${row.key}`,
      })),
    });
  }

  if (users.ok && users.value.length > 0) {
    groups.push({
      key: "usuarios",
      label: "Usuarios",
      results: users.value.map((row) => ({
        key: `user-${row.id}`,
        title: row.name,
        description: `${row.email} · ${row.status}`,
        href: `/admin/usuarios/${row.id}`,
      })),
    });
  }

  return groups;
}
