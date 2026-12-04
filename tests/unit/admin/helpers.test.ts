import { describe, expect, it } from "vitest";

import { formatAuditJson, redactAuditJson } from "@/features/admin/audit/redact";
import {
  formatBytes,
  formatParameterValue,
} from "@/features/admin/format";
import {
  filterNavGroups,
  resolveBreadcrumbs,
} from "@/features/admin/nav";
import {
  parseFilterParam,
  parsePageParam,
  rangesOverlap,
} from "@/features/admin/lib/validation";

/**
 * Pruebas de los helpers puros del panel administrativo.
 *
 * No tocan base de datos ni Next: validan la lógica que comparten formularios,
 * navegación, auditoría y paginación.
 */

describe("rangesOverlap (vigencias de parámetros legales)", () => {
  const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

  it("detecta solapamiento entre dos rangos abiertos", () => {
    expect(
      rangesOverlap(
        { from: day("2026-01-01"), to: null },
        { from: day("2026-06-01"), to: null },
      ),
    ).toBe(true);
  });

  it("no considera solapados rangos contiguos (fin exclusivo)", () => {
    expect(
      rangesOverlap(
        { from: day("2026-01-01"), to: day("2026-06-01") },
        { from: day("2026-06-01"), to: null },
      ),
    ).toBe(false);
  });

  it("no considera solapados rangos separados", () => {
    expect(
      rangesOverlap(
        { from: day("2026-01-01"), to: day("2026-03-01") },
        { from: day("2026-06-01"), to: day("2026-12-31") },
      ),
    ).toBe(false);
  });

  it("detecta un rango que contiene a otro", () => {
    expect(
      rangesOverlap(
        { from: day("2026-01-01"), to: null },
        { from: day("2026-02-01"), to: day("2026-03-01") },
      ),
    ).toBe(true);
  });
});

describe("redactAuditJson", () => {
  it("enmascara claves sensibles sin perder el resto del detalle", () => {
    const redacted = redactAuditJson({
      email: "admin@calculaco.local",
      password: "super-secreta",
      passwordHash: "$2b$12$abc",
      nested: { apiKey: "sk-123", status: "ACTIVE" },
    }) as Record<string, unknown>;

    expect(redacted.email).toBe("admin@calculaco.local");
    expect(redacted.password).toBe("[redactado]");
    expect(redacted.passwordHash).toBe("[redactado]");
    const nested = redacted.nested as Record<string, unknown>;
    expect(nested.apiKey).toBe("[redactado]");
    expect(nested.status).toBe("ACTIVE");
  });

  it("serializa con indentación para el visor", () => {
    const text = formatAuditJson({ action: "admin.calculator.create" });
    expect(text).toContain('"action"');
    expect(text).toContain("\n");
  });

  it("devuelve un marcador para valores ausentes", () => {
    expect(formatAuditJson(null)).toBe("—");
  });
});

describe("filterNavGroups (sidebar por permisos)", () => {
  it("oculta elementos sin permiso y grupos que quedan vacíos", () => {
    const groups = filterNavGroups(["dashboard.view", "calculator.view"]);

    const keys = groups.flatMap((group) => group.items.map((item) => item.key));
    expect(keys).toContain("dashboard");
    expect(keys).toContain("calculadoras");
    expect(keys).not.toContain("usuarios");
    expect(keys).not.toContain("categorias");
    expect(groups.every((group) => group.items.length > 0)).toBe(true);
  });

  it("con todos los permisos devuelve las 21 secciones declaradas", () => {
    const allPermissions = [
      "dashboard.view",
      "calculator.view",
      "category.manage",
      "param.view",
      "indicator.manage",
      "article.view",
      "page.manage",
      "media.manage",
      "menu.manage",
      "comment.manage",
      "ai.view",
      "ai.job.manage",
      "seo.manage",
      "ads.manage",
      "redirect.manage",
      "analytics.view",
      "user.view",
      "role.manage",
      "backup.view",
      "audit.view",
      "settings.manage",
    ];
    const count = filterNavGroups(allPermissions).flatMap(
      (group) => group.items,
    ).length;
    expect(count).toBe(21);
  });
});

describe("resolveBreadcrumbs", () => {
  it("genera migas del dashboard", () => {
    expect(resolveBreadcrumbs("/admin").map((crumb) => crumb.label)).toEqual([
      "Panel",
      "Dashboard",
    ]);
  });

  it("incluye la sección y el detalle de edición", () => {
    const crumbs = resolveBreadcrumbs("/admin/calculadoras/abc123");
    expect(crumbs.map((crumb) => crumb.label)).toEqual([
      "Panel",
      "Calculadoras",
      "Editar",
    ]);
  });

  it("usa la clave del parámetro legal en la miga", () => {
    const crumbs = resolveBreadcrumbs("/admin/parametros-legales/smmlv");
    expect(crumbs[crumbs.length - 1]?.label).toBe("smmlv");
  });
});

describe("formato del panel", () => {
  it("formatea bytes con unidades binarias", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(1024)).toBe("1 KB");
    expect(formatBytes(1536)).toBe("1,5 KB");
    expect(formatBytes(null)).toBe("—");
  });

  it("formatea valores de parámetros según la unidad", () => {
    expect(formatParameterValue(1423500, "COP")).toContain("1.423.500");
    expect(formatParameterValue(4.5, "PERCENT")).toBe("4,5 %");
    expect(formatParameterValue(null, "NUMBER", "pendiente")).toBe("pendiente");
    expect(formatParameterValue(null, "NUMBER")).toBe("Sin valor");
  });
});

describe("parámetros de paginación y filtros", () => {
  it("normaliza la página a un entero positivo", () => {
    expect(parsePageParam(undefined)).toBe(1);
    expect(parsePageParam("3")).toBe(3);
    expect(parsePageParam("0")).toBe(1);
    expect(parsePageParam("-2")).toBe(1);
    expect(parsePageParam("abc")).toBe(1);
    expect(parsePageParam(["4"])).toBe(4);
  });

  it("recorta y limita el texto del filtro", () => {
    expect(parseFilterParam("  hola  ")).toBe("hola");
    expect(parseFilterParam(undefined)).toBe("");
    expect(parseFilterParam("x".repeat(300), 20)).toHaveLength(20);
  });
});
