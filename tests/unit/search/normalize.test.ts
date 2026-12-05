import { describe, expect, it } from "vitest";

import { cleanQuery, foldText, normalizeQuery, tokenize } from "@/lib/search/normalize";

describe("normalización de búsqueda", () => {
  it("elimina tildes, mayúsculas y diacríticos", () => {
    expect(foldText("Liquidación")).toBe("liquidacion");
    expect(foldText("CESANTÍAS")).toBe("cesantias");
    expect(foldText("Pensión")).toBe("pension");
    expect(foldText("Años")).toBe("anos");
  });

  it("conserva números y símbolos útiles como 4x1000", () => {
    expect(foldText("4x1000")).toBe("4x1000");
    expect(foldText("IVA 19%")).toBe("iva 19");
    expect(foldText("GMF (4x1000)")).toBe("gmf 4x1000");
  });

  it("colapsa espacios y signos", () => {
    expect(foldText("  prima   de   servicios ")).toBe("prima de servicios");
    expect(foldText("¿Cuánto es el IVA?")).toBe("cuanto es el iva");
  });

  it("tokeniza la consulta en palabras", () => {
    expect(tokenize("  Liquidación   LABORAL ")).toEqual(["liquidacion", "laboral"]);
    expect(tokenize("")).toEqual([]);
    expect(tokenize("...")).toEqual([]);
  });

  it("normaliza y limpia la consulta visible", () => {
    expect(normalizeQuery("Cesantías")).toBe("cesantias");
    expect(cleanQuery("  hola   mundo  ")).toBe("hola mundo");
    expect(cleanQuery("x".repeat(300)).length).toBe(120);
  });
});
