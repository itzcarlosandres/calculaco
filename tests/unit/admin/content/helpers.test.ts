import { describe, expect, it } from "vitest";

import {
  computeReorder,
  normalizeOrders,
  sortByOrder,
} from "@/features/admin/menus/lib/order";
import {
  allowedArticleStatuses,
  permissionForArticleStatus,
  isPublicArticleStatus,
} from "@/features/admin/articles/lib/status";
import {
  bogotaLocalToUtc,
  isDatetimeLocalValue,
  isScheduleDue,
  utcToBogotaLocal,
} from "@/features/admin/articles/lib/datetime";
import {
  contentLengthDelta,
  formatLengthDelta,
  parseFaqsJson,
  parseReferencesJson,
  parseStringArray,
  serializeFaqs,
  serializeReferences,
  summarizeRevisionChanges,
} from "@/features/admin/articles/lib/content";

const items = [
  { id: "a", order: 0 },
  { id: "b", order: 1 },
  { id: "c", order: 2 },
];

describe("orden de ítems de menú", () => {
  it("sube un ítem intercambiando con el anterior", () => {
    expect(computeReorder(items, "b", "up")).toEqual([
      { id: "b", order: 0 },
      { id: "a", order: 1 },
    ]);
  });

  it("baja un ítem intercambiando con el siguiente", () => {
    expect(computeReorder(items, "b", "down")).toEqual([
      { id: "b", order: 2 },
      { id: "c", order: 1 },
    ]);
  });

  it("no hace nada en los extremos", () => {
    expect(computeReorder(items, "a", "up")).toBeNull();
    expect(computeReorder(items, "c", "down")).toBeNull();
    expect(computeReorder(items, "zzz", "up")).toBeNull();
  });

  it("reordena la secuencia completa si los order están repetidos", () => {
    const repeated = [
      { id: "x", order: 0 },
      { id: "y", order: 0 },
      { id: "z", order: 0 },
    ];
    const result = computeReorder(repeated, "y", "up");
    expect(result).toHaveLength(3);
    expect(result?.find((pair) => pair.id === "y")?.order).toBe(0);
    expect(result?.find((pair) => pair.id === "x")?.order).toBe(1);
  });

  it("ordena y normaliza", () => {
    expect(sortByOrder([...items].reverse()).map((item) => item.id)).toEqual([
      "a",
      "b",
      "c",
    ]);
    expect(normalizeOrders([{ id: "q", order: 7 }, { id: "r", order: 3 }])).toEqual([
      { id: "r", order: 0 },
      { id: "q", order: 1 },
    ]);
  });
});

describe("permisos por estado editorial", () => {
  it("publicar y programar exigen article.publish", () => {
    expect(permissionForArticleStatus("PUBLISHED")).toBe("article.publish");
    expect(permissionForArticleStatus("SCHEDULED")).toBe("article.publish");
  });

  it("aprobar exige article.approve", () => {
    expect(permissionForArticleStatus("APPROVED")).toBe("article.approve");
  });

  it("borrador y revisión no exigen permiso extra", () => {
    expect(permissionForArticleStatus("DRAFT")).toBeNull();
    expect(permissionForArticleStatus("PENDING_REVIEW")).toBeNull();
  });

  it("filtra los estados según los permisos del usuario", () => {
    expect(allowedArticleStatuses(["article.update"])).toEqual([
      "DRAFT",
      "PENDING_REVIEW",
      "ARCHIVED",
    ]);
    expect(
      allowedArticleStatuses(["article.update", "article.publish"]),
    ).toEqual(["DRAFT", "PENDING_REVIEW", "SCHEDULED", "PUBLISHED", "ARCHIVED"]);
    expect(allowedArticleStatuses(["article.publish", "article.approve"])).toContain(
      "APPROVED",
    );
  });

  it("solo PUBLISHED es público", () => {
    expect(isPublicArticleStatus("PUBLISHED")).toBe(true);
    expect(isPublicArticleStatus("SCHEDULED")).toBe(false);
  });
});

describe("fechas de programación (UTC−5)", () => {
  it("convierte hora de Bogotá a UTC", () => {
    const utc = bogotaLocalToUtc("2026-12-24T08:30");
    expect(utc?.toISOString()).toBe("2026-12-24T13:30:00.000Z");
  });

  it("convierte UTC a hora de Bogotá", () => {
    expect(utcToBogotaLocal(new Date("2026-12-24T13:30:00.000Z"))).toBe(
      "2026-12-24T08:30",
    );
    expect(utcToBogotaLocal(new Date("2026-01-01T04:59:00.000Z"))).toBe(
      "2025-12-31T23:59",
    );
    expect(utcToBogotaLocal(null)).toBe("");
  });

  it("valida el formato datetime-local", () => {
    expect(isDatetimeLocalValue("2026-12-24T08:30")).toBe(true);
    expect(isDatetimeLocalValue("2026-02-30T08:30")).toBe(false);
    expect(isDatetimeLocalValue("2026-12-24 08:30")).toBe(false);
    expect(isDatetimeLocalValue("2026-12-24T25:00")).toBe(false);
    expect(bogotaLocalToUtc("mañana")).toBeNull();
  });

  it("decide si una programación ya venció", () => {
    const now = new Date("2026-12-04T12:00:00.000Z");
    expect(isScheduleDue(new Date("2026-12-04T11:59:00.000Z"), now)).toBe(true);
    expect(isScheduleDue(new Date("2026-12-04T12:01:00.000Z"), now)).toBe(false);
    expect(isScheduleDue(null, now)).toBe(false);
  });
});

describe("normalización de FAQs y referencias", () => {
  it("descarta FAQs incompletas", () => {
    expect(
      parseFaqsJson([
        { question: "¿Qué es?", answer: "Una definición." },
        { question: "Sin respuesta", answer: "  " },
        "texto",
        null,
      ]),
    ).toEqual([{ question: "¿Qué es?", answer: "Una definición." }]);
  });

  it("acepta llaves en español", () => {
    expect(parseFaqsJson([{ pregunta: "P", respuesta: "R" }])).toEqual([
      { question: "P", answer: "R" },
    ]);
  });

  it("descarta referencias sin título", () => {
    expect(
      parseReferencesJson([
        { title: "Ley 2101 de 2021", url: "https://www.funcionpublica.gov.co", source: "Presidencia" },
        { url: "https://ejemplo.com" },
        { title: "  " },
      ]),
    ).toEqual([
      { title: "Ley 2101 de 2021", url: "https://www.funcionpublica.gov.co", source: "Presidencia" },
    ]);
  });

  it("tolera JSON inválido", () => {
    expect(parseFaqsJson(null)).toEqual([]);
    expect(parseReferencesJson({})).toEqual([]);
    expect(parseStringArray(["a", "", 3, "b"])).toEqual(["a", "b"]);
    expect(parseStringArray(null)).toEqual([]);
  });

  it("serializa descartando vacíos", () => {
    expect(
      serializeFaqs([
        { question: " P ", answer: " R " },
        { question: "", answer: "solo respuesta" },
      ]),
    ).toEqual([{ question: "P", answer: "R" }]);
    expect(
      serializeReferences([{ title: " Fuente ", url: "", source: "" }]),
    ).toEqual([{ title: "Fuente", url: "", source: "" }]);
  });
});

describe("comparación de revisiones", () => {
  const base = {
    title: "Título",
    excerpt: "Resumen",
    contentHtml: "<p>Hola</p>",
    status: "DRAFT",
  };

  it("devuelve los campos modificados", () => {
    const changes = summarizeRevisionChanges(base, {
      ...base,
      title: "Título nuevo",
      contentHtml: "<p>Hola mundo</p>",
    });
    expect(changes.map((change) => change.field)).toEqual(["title", "contentHtml"]);
    expect(changes.map((change) => change.label)).toEqual(["Título", "Contenido"]);
  });

  it("no reporta cambios cuando todo es igual", () => {
    expect(summarizeRevisionChanges(base, { ...base })).toEqual([]);
  });

  it("sin versión anterior no hay comparación", () => {
    expect(summarizeRevisionChanges(null, base)).toEqual([]);
  });

  it("mide el cambio de longitud del contenido", () => {
    expect(contentLengthDelta("<p>Hola</p>", "<p>Hola mundo</p>")).toBe(6);
    expect(formatLengthDelta(6)).toBe("+6 caracteres");
    expect(formatLengthDelta(-3)).toBe("−3 caracteres");
    expect(formatLengthDelta(0)).toBe("sin cambios de longitud");
  });
});
