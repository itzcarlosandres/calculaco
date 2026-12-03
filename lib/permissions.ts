/**
 * Catálogo de permisos RBAC y permisos por rol.
 *
 * Los roles del sistema son cinco (docs/SECURITY.md). Un usuario puede tener
 * varios roles; sus permisos efectivos son la unión. La verificación real se
 * hace siempre en el servidor (`lib/auth/session.ts` → `requirePermission`).
 */

export const PERMISSION_GROUPS = [
  "dashboard",
  "calculators",
  "content",
  "ai",
  "parameters",
  "seo",
  "ads",
  "ops",
  "users",
  "analytics",
] as const;

export type PermissionGroup = (typeof PERMISSION_GROUPS)[number];

export const PERMISSIONS = {
  "dashboard.view": { group: "dashboard", label: "Ver dashboard" },

  "calculator.view": { group: "calculators", label: "Ver calculadoras" },
  "calculator.create": { group: "calculators", label: "Crear calculadoras" },
  "calculator.update": { group: "calculators", label: "Editar calculadoras" },
  "calculator.publish": { group: "calculators", label: "Publicar calculadoras" },
  "calculator.delete": { group: "calculators", label: "Archivar calculadoras" },
  "category.manage": { group: "calculators", label: "Gestionar categorías" },

  "article.view": { group: "content", label: "Ver artículos" },
  "article.create": { group: "content", label: "Crear artículos" },
  "article.update": { group: "content", label: "Editar artículos" },
  "article.approve": { group: "content", label: "Aprobar artículos" },
  "article.publish": { group: "content", label: "Publicar artículos" },
  "article.delete": { group: "content", label: "Mover a papelera" },
  "media.manage": { group: "content", label: "Gestionar biblioteca multimedia" },
  "page.manage": { group: "content", label: "Gestionar páginas" },
  "menu.manage": { group: "content", label: "Gestionar menús" },
  "comment.manage": { group: "content", label: "Gestionar comentarios y sugerencias" },

  "ai.view": { group: "ai", label: "Ver AI Studio" },
  "ai.generate": { group: "ai", label: "Generar contenido con IA" },
  "ai.manage": { group: "ai", label: "Configurar proveedor y plantillas de IA" },
  "ai.job.manage": { group: "ai", label: "Gestionar cola de generación" },

  "param.view": { group: "parameters", label: "Ver parámetros legales" },
  "param.manage": { group: "parameters", label: "Modificar parámetros legales" },
  "indicator.manage": { group: "parameters", label: "Gestionar indicadores económicos" },

  "seo.manage": { group: "seo", label: "Gestionar SEO" },
  "ads.manage": { group: "ads", label: "Gestionar publicidad" },
  "redirect.manage": { group: "seo", label: "Gestionar redirecciones" },

  "backup.view": { group: "ops", label: "Ver respaldos" },
  "backup.run": { group: "ops", label: "Ejecutar respaldos" },
  "audit.view": { group: "ops", label: "Ver registros de auditoría" },
  "settings.manage": { group: "ops", label: "Gestionar configuración general" },

  "user.view": { group: "users", label: "Ver usuarios" },
  "user.manage": { group: "users", label: "Gestionar usuarios" },
  "role.manage": { group: "users", label: "Gestionar roles y permisos" },

  "analytics.view": { group: "analytics", label: "Ver analíticas" },
} as const satisfies Record<
  string,
  { group: PermissionGroup; label: string }
>;

export type PermissionKey = keyof typeof PERMISSIONS;

export const ALL_PERMISSION_KEYS = Object.keys(PERMISSIONS) as PermissionKey[];

export const ROLE_KEYS = [
  "SUPERADMIN",
  "ADMIN",
  "EDITOR",
  "REVIEWER",
  "ANALYST",
] as const;

export type RoleKey = (typeof ROLE_KEYS)[number];

export const ROLE_DEFINITIONS: Record<
  RoleKey,
  { name: string; description: string; permissions: PermissionKey[] }
> = {
  SUPERADMIN: {
    name: "Superadministrador",
    description:
      "Control total del sistema, usuarios, roles, configuración y respaldos.",
    permissions: [...ALL_PERMISSION_KEYS],
  },
  ADMIN: {
    name: "Administrador",
    description:
      "Gestiona contenido, parámetros, SEO, publicidad y operación; no administra roles.",
    permissions: ALL_PERMISSION_KEYS.filter((key) => key !== "role.manage"),
  },
  EDITOR: {
    name: "Editor",
    description:
      "Crea y edita calculadoras, artículos y multimedia; no publica ni aprueba.",
    permissions: [
      "dashboard.view",
      "calculator.view",
      "calculator.create",
      "calculator.update",
      "article.view",
      "article.create",
      "article.update",
      "media.manage",
      "page.manage",
      "ai.view",
      "ai.generate",
      "param.view",
      "analytics.view",
    ],
  },
  REVIEWER: {
    name: "Revisor",
    description:
      "Revisa y aprueba contenido editorial y valida parámetros legales.",
    permissions: [
      "dashboard.view",
      "calculator.view",
      "article.view",
      "article.approve",
      "article.publish",
      "comment.manage",
      "param.view",
      "ai.view",
      "analytics.view",
    ],
  },
  ANALYST: {
    name: "Analista",
    description: "Consulta métricas, contenidos y resultados de IA.",
    permissions: [
      "dashboard.view",
      "analytics.view",
      "calculator.view",
      "article.view",
      "param.view",
      "ai.view",
    ],
  },
};

export function hasPermission(
  permissions: readonly string[] | undefined | null,
  key: PermissionKey,
): boolean {
  return (permissions ?? []).includes(key);
}

export function hasAnyPermission(
  permissions: readonly string[] | undefined | null,
  keys: readonly PermissionKey[],
): boolean {
  const set = new Set(permissions ?? []);
  return keys.some((key) => set.has(key));
}

/** Permisos efectivos de una lista de roles. */
export function permissionsForRoles(roles: readonly RoleKey[]): PermissionKey[] {
  const union = new Set<PermissionKey>();
  for (const role of roles) {
    for (const permission of ROLE_DEFINITIONS[role]?.permissions ?? []) {
      union.add(permission);
    }
  }
  return [...union];
}

export function isPermissionKey(value: string): value is PermissionKey {
  return value in PERMISSIONS;
}
