import { describe, expect, it } from "vitest";

import {
  isValidSlug,
  normalizeSlug,
  SLUG_MAX_LENGTH,
  slugifyTitle,
  uniqueSlug,
} from "@/features/admin/articles/lib/slug";

describe("slugifyTitle", () => {
  it("quita acentos, signos y espacios", () => {
    expect(slugifyTitle("¿Cómo leer una liquidación laboral?")).toBe(
      "como-leer-una-liquidacion-laboral",
    );
  });

  it("resuelve la eñe y las comillas tipográficas", () => {
    expect(slugifyTitle("El niño y la “UVT”")).toBe("el-nino-y-la-uvt");
  });

  it("colapsa separadores repetidos y recorta los extremos", () => {
    expect(slugifyTitle("  --Hola   mundo--  ")).toBe("hola-mundo");
  });

  it("respeta el largo máximo", () => {
    const long = "a".repeat(200);
    expect(slugifyTitle(long).length).toBeLessThanOrEqual(SLUG_MAX_LENGTH);
  });

  it("devuelve cadena vacía si no queda nada utilizable", () => {
    expect(slugifyTitle("!!!")).toBe("");
  });
});

describe("isValidSlug", () => {
  it("acepta slugs canónicos", () => {
    expect(isValidSlug("liquidacion-laboral")).toBe(true);
    expect(isValidSlug("mvp2")).toBe(true);
  });

  it("rechaza acentos, mayúsculas, guiones dobles y extremos", () => {
    expect(isValidSlug("liquidación")).toBe(false);
    expect(isValidSlug("Liquidacion")).toBe(false);
    expect(isValidSlug("doble--guion")).toBe(false);
    expect(isValidSlug("-inicio")).toBe(false);
    expect(isValidSlug("final-")).toBe(false);
    expect(isValidSlug("con espacio")).toBe(false);
    expect(isValidSlug("")).toBe(false);
  });
});

describe("normalizeSlug", () => {
  it("arregla lo que el usuario escribe con prisa", () => {
    expect(normalizeSlug("Mi Artículo Sobre UVT")).toBe("mi-articulo-sobre-uvt");
  });
});

describe("uniqueSlug", () => {
  it("devuelve la base si está libre", () => {
    expect(uniqueSlug("laboral", ["financiera"])).toBe("laboral");
  });

  it("añade sufijo numérico cuando ya existe", () => {
    expect(uniqueSlug("laboral", ["laboral"])).toBe("laboral-2");
    expect(uniqueSlug("laboral", ["laboral", "laboral-2"])).toBe("laboral-3");
  });

  it("usa un slug por defecto cuando la base queda vacía", () => {
    expect(uniqueSlug("!!!", [])).toBe("sin-titulo");
  });
});
