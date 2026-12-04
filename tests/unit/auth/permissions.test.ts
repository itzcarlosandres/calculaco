import { describe, expect, it } from "vitest";

import {
  ALL_PERMISSION_KEYS,
  hasAnyPermission,
  hasPermission,
  isPermissionKey,
  PERMISSIONS,
  permissionsForRoles,
  ROLE_DEFINITIONS,
  ROLE_KEYS,
} from "@/lib/permissions";

/**
 * Catálogo RBAC: roles del sistema y permisos efectivos (unión de roles).
 * La verificación real ocurre siempre en el servidor; estas pruebas fijan el
 * contrato que consumen `requirePermission` y `assertPermission`.
 */
describe("permisos por rol", () => {
  it("SUPERADMIN tiene todos los permisos del catálogo", () => {
    const permissions = permissionsForRoles(["SUPERADMIN"]);

    expect(permissions).toHaveLength(ALL_PERMISSION_KEYS.length);
    expect(new Set(permissions).size).toBe(permissions.length);
    for (const key of ALL_PERMISSION_KEYS) {
      expect(permissions).toContain(key);
    }
  });

  it("ADMIN no puede administrar roles", () => {
    const permissions = permissionsForRoles(["ADMIN"]);

    expect(permissions).toContain("user.manage");
    expect(permissions).toContain("settings.manage");
    expect(permissions).not.toContain("role.manage");
  });

  it("EDITOR no publica ni aprueba contenido", () => {
    const permissions = permissionsForRoles(["EDITOR"]);

    expect(permissions).toContain("article.create");
    expect(permissions).toContain("calculator.update");
    expect(permissions).not.toContain("article.publish");
    expect(permissions).not.toContain("article.approve");
    expect(permissions).not.toContain("user.manage");
  });

  it("ANALYST solo consulta", () => {
    const permissions = permissionsForRoles(["ANALYST"]);

    expect(permissions).toContain("analytics.view");
    expect(permissions).toContain("dashboard.view");
    expect(permissions).not.toContain("article.update");
    expect(permissions).not.toContain("param.manage");
  });

  it("une los permisos de varios roles sin duplicados", () => {
    const permissions = permissionsForRoles(["EDITOR", "REVIEWER"]);

    expect(permissions).toContain("article.update");
    expect(permissions).toContain("article.approve");
    expect(new Set(permissions).size).toBe(permissions.length);
  });

  it("ignora claves de rol desconocidas en tiempo de ejecución", () => {
    // El tipo lo impide en compilación; en runtime no debe romper.
    expect(permissionsForRoles(["NO-EXISTE" as never])).toEqual([]);
  });

  it("todos los roles definidos declaran permisos válidos", () => {
    for (const role of ROLE_KEYS) {
      expect(ROLE_DEFINITIONS[role].permissions.length).toBeGreaterThan(0);
      for (const permission of ROLE_DEFINITIONS[role].permissions) {
        expect(isPermissionKey(permission)).toBe(true);
      }
    }
  });
});

describe("helpers de verificación", () => {
  const editorPermissions = permissionsForRoles(["EDITOR"]);

  it("hasPermission responde con listas y con null", () => {
    expect(hasPermission(editorPermissions, "article.create")).toBe(true);
    expect(hasPermission(editorPermissions, "article.publish")).toBe(false);
    expect(hasPermission(null, "article.create")).toBe(false);
    expect(hasPermission(undefined, "article.create")).toBe(false);
  });

  it("hasAnyPermission acepta uniones", () => {
    expect(
      hasAnyPermission(editorPermissions, ["article.publish", "article.create"]),
    ).toBe(true);
    expect(
      hasAnyPermission(editorPermissions, ["user.manage", "role.manage"]),
    ).toBe(false);
  });

  it("isPermissionKey distingue permisos del catálogo", () => {
    expect(isPermissionKey("dashboard.view")).toBe(true);
    expect(isPermissionKey("dashboard.destroy")).toBe(false);
  });

  it("cada permiso declara grupo y etiqueta", () => {
    for (const [key, value] of Object.entries(PERMISSIONS)) {
      expect(isPermissionKey(key)).toBe(true);
      expect(value.label.length).toBeGreaterThan(0);
      expect(value.group.length).toBeGreaterThan(0);
    }
  });
});
