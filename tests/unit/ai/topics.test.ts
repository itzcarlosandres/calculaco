import { describe, expect, it } from "vitest";

import {
  MAX_BULK_TOPICS,
  parseBulkTopics,
} from "@/services/ai/topics";

/** Pruebas del intérprete de temas para la generación masiva. */

describe("parseBulkTopics en modo texto", () => {
  it("acepta un tema por línea, viñetas y comentarios", () => {
    const result = parseBulkTopics(
      [
        "# Temas pendientes",
        "",
        "- Cómo calcular las cesantías",
        "* Prima de servicios",
        "1. Vacaciones",
        "  Intereses de cesantías  ",
      ].join("\n"),
    );

    expect(result.mode).toBe("text");
    expect(result.invalid).toEqual([]);
    expect(result.topics.map((topic) => topic.topic)).toEqual([
      "Cómo calcular las cesantías",
      "Prima de servicios",
      "Vacaciones",
      "Intereses de cesantías",
    ]);
    expect(result.topics[0]?.line).toBe(3);
  });

  it("separa tema, palabra clave y categoría con barra vertical", () => {
    const result = parseBulkTopics(
      "Cesantías | cesantías | laboral\nPrima | prima",
    );

    expect(result.topics[0]).toMatchObject({
      topic: "Cesantías",
      primaryKeyword: "cesantías",
      category: "laboral",
    });
    expect(result.topics[1]?.primaryKeyword).toBe("prima");
    expect(result.topics[1]?.category).toBeNull();
  });

  it("reporta duplicados dentro del lote y no los encola", () => {
    const result = parseBulkTopics(
      "Cesantías\nPRIMA DE SERVICIOS\ncesantías\nPrima de servicios",
    );

    expect(result.topics).toHaveLength(2);
    expect(result.duplicatesInInput).toEqual([
      "cesantías",
      "Prima de servicios",
    ]);
  });

  it("rechaza temas cortos o con HTML", () => {
    const result = parseBulkTopics("AB\n<b>Cesantías</b>\nTema válido");

    expect(result.topics.map((topic) => topic.topic)).toEqual(["Tema válido"]);
    expect(result.invalid).toHaveLength(2);
    expect(result.invalid[0]?.reason).toContain("al menos");
    expect(result.invalid[1]?.reason).toContain("HTML");
  });

  it("aplica el límite de temas por lote", () => {
    const result = parseBulkTopics("Tema uno\nTema dos\nTema tres", {
      maxTopics: 2,
    });

    expect(result.topics).toHaveLength(2);
    expect(result.invalid).toHaveLength(1);
    expect(result.invalid[0]?.reason).toContain("Límite");
    expect(MAX_BULK_TOPICS).toBe(50);
  });
});

describe("parseBulkTopics en modo CSV", () => {
  it("reconoce la cabecera y las columnas", () => {
    const csv = [
      "tema,palabra clave,categoria,intencion,tono,publico,instrucciones",
      '"Cesantías, todo lo que debes saber",cesantías,laboral,informacional,informativo,Empleados,Verificar Ley 50',
      "Prima de servicios,prima,laboral,,,,",
    ].join("\n");

    const result = parseBulkTopics(csv);

    expect(result.mode).toBe("csv");
    expect(result.topics).toHaveLength(2);
    expect(result.topics[0]).toMatchObject({
      topic: "Cesantías, todo lo que debes saber",
      primaryKeyword: "cesantías",
      category: "laboral",
      searchIntent: "informacional",
      tone: "informativo",
      audience: "Empleados",
      instructions: "Verificar Ley 50",
      line: 2,
    });
    expect(result.topics[1]?.primaryKeyword).toBe("prima");
  });

  it("acepta punto y coma como separador", () => {
    const result = parseBulkTopics(
      "tema;keyword\nCesantías;cesantías\nPrima;prima",
    );

    expect(result.mode).toBe("csv");
    expect(result.topics).toHaveLength(2);
    expect(result.topics[0]?.primaryKeyword).toBe("cesantías");
  });

  it("reporta filas sin tema como inválidas", () => {
    const result = parseBulkTopics(
      "tema,keyword\nCesantías,cesantías\n,prima\nAB,x",
    );

    expect(result.topics).toHaveLength(1);
    expect(result.invalid).toHaveLength(2);
    expect(result.invalid[0]?.line).toBe(3);
  });

  it("trata como texto un CSV sin cabecera reconocida", () => {
    const result = parseBulkTopics("foo,bar\nbaz,qux");

    expect(result.mode).toBe("text");
    expect(result.topics.map((topic) => topic.topic)).toEqual([
      "foo,bar",
      "baz,qux",
    ]);
  });

  it("devuelve un resultado vacío con texto vacío", () => {
    const result = parseBulkTopics("   \n\n");
    expect(result.topics).toEqual([]);
    expect(result.invalid).toEqual([]);
  });
});
