import type { Prisma } from "@prisma/client";

import { prisma } from "@/lib/db";

import { roleLabel } from "@/features/admin/format";
import type { RoleKey } from "@/lib/permissions";

/** Consultas de usuarios y roles para el panel. */

export const USERS_PAGE_SIZE = 20;

export type AdminUserListRow = {
  id: string;
  name: string;
  email: string;
  status: string;
  roles: string[];
  twoFactorEnabled: boolean;
  lastLoginAt: Date | null;
  createdAt: Date;
};

export type AdminUserFilters = {
  search?: string;
  status?: string;
  page?: number;
};

export async function listAdminUsers(filters: AdminUserFilters = {}) {
  const page = Math.max(1, filters.page ?? 1);
  const search = (filters.search ?? "").trim();
  const status =
    filters.status === "ACTIVE" ||
    filters.status === "SUSPENDED" ||
    filters.status === "INVITED"
      ? filters.status
      : undefined;

  const where: Prisma.UserWhereInput = {
    ...(status ? { status } : {}),
    ...(search
      ? {
          OR: [
            { name: { contains: search, mode: "insensitive" } },
            { email: { contains: search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [rows, total] = await Promise.all([
    prisma.user.findMany({
      where,
      orderBy: [{ createdAt: "desc" }],
      skip: (page - 1) * USERS_PAGE_SIZE,
      take: USERS_PAGE_SIZE,
      select: {
        id: true,
        name: true,
        email: true,
        status: true,
        twoFactorEnabled: true,
        lastLoginAt: true,
        createdAt: true,
        roles: { select: { role: { select: { key: true } } } },
      },
    }),
    prisma.user.count({ where }),
  ]);

  return {
    rows: rows.map((row) => ({
      id: row.id,
      name: row.name,
      email: row.email,
      status: row.status,
      roles: row.roles.map((userRole) => userRole.role.key),
      twoFactorEnabled: row.twoFactorEnabled,
      lastLoginAt: row.lastLoginAt,
      createdAt: row.createdAt,
    })) satisfies AdminUserListRow[],
    total,
    page,
    pageSize: USERS_PAGE_SIZE,
  };
}

export type AdminUserDetail = {
  id: string;
  name: string;
  email: string;
  status: string;
  twoFactorEnabled: boolean;
  failedLoginCount: number;
  lockedUntil: Date | null;
  lastLoginAt: Date | null;
  createdAt: Date;
  roles: string[];
  activeSessions: number;
};

export async function getAdminUser(id: string): Promise<AdminUserDetail | null> {
  const row = await prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      email: true,
      status: true,
      twoFactorEnabled: true,
      failedLoginCount: true,
      lockedUntil: true,
      lastLoginAt: true,
      createdAt: true,
      roles: { select: { role: { select: { key: true } } } },
      _count: {
        select: {
          sessions: { where: { revokedAt: null, expires: { gt: new Date() } } },
        },
      },
    },
  });

  if (!row) return null;

  return {
    id: row.id,
    name: row.name,
    email: row.email,
    status: row.status,
    twoFactorEnabled: row.twoFactorEnabled,
    failedLoginCount: row.failedLoginCount,
    lockedUntil: row.lockedUntil,
    lastLoginAt: row.lastLoginAt,
    createdAt: row.createdAt,
    roles: row.roles.map((userRole) => userRole.role.key),
    activeSessions: row._count.sessions,
  };
}

export type AdminRoleOption = {
  id: string;
  key: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  userCount: number;
  permissionCount: number;
};

export async function listAdminRoles(): Promise<AdminRoleOption[]> {
  const rows = await prisma.role.findMany({
    orderBy: { key: "asc" },
    select: {
      id: true,
      key: true,
      name: true,
      description: true,
      isSystem: true,
      _count: { select: { users: true, permissions: true } },
    },
  });

  return rows.map((row) => ({
    id: row.id,
    key: row.key,
    name: row.name || roleLabel(row.key as RoleKey),
    description: row.description,
    isSystem: row.isSystem,
    userCount: row._count.users,
    permissionCount: row._count.permissions,
  }));
}

export async function isEmailTaken(email: string, exceptId?: string): Promise<boolean> {
  const row = await prisma.user.findFirst({
    where: {
      email: email.trim().toLowerCase(),
      ...(exceptId ? { id: { not: exceptId } } : {}),
    },
    select: { id: true },
  });
  return row !== null;
}
