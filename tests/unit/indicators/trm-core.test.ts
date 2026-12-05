import { describe, expect, it } from "vitest";

import {
  isTrmStale,
  parseTrmPayload,
  trmQueryUrl,
} from "@/lib/indicators/trm-core";

describe("parseTrmPayload", () => {
  it("interpreta la fila del dataset de la Superfinanciera", () => {
    const quote = parseTrmPayload([
      {
        valor: "3523.12",
        vigenciadesde: "2026-12-05T00:00:00.000",
        vigenciahasta: "2026-12-07T00:00:00.000",
      },
    ]);

    expect(quote).toEqual({
      value: 3523.12,
      validFrom: "2026-12-05",
      validTo: "2026-12-07",
    });
  });

  it("rechaza payloads inválidos sin inventar una cifra", () => {
    expect(parseTrmPayload(null)).toBeNull();
    expect(parseTrmPayload([])).toBeNull();
    expect(parseTrmPayload([{ vigenciadesde: "2026-12-05" }])).toBeNull();
    expect(parseTrmPayload([{ valor: "abc", vigenciadesde: "2026-12-05" }])).toBeNull();
    expect(parseTrmPayload([{ valor: "0", vigenciadesde: "2026-12-05" }])).toBeNull();
    expect(parseTrmPayload([{ valor: "3500", vigenciadesde: "05/12/2026" }])).toBeNull();
  });

  it("acepta filas sin fecha de fin de vigencia", () => {
    const quote = parseTrmPayload([{ valor: "3500", vigenciadesde: "2026-12-05" }]);
    expect(quote?.validTo).toBeNull();
  });
});

describe("isTrmStale", () => {
  const now = new Date("2026-12-05T18:00:00.000Z");

  it("marca vencido cuando no hay fecha de verificación", () => {
    expect(isTrmStale({ verifiedAt: null, now })).toBe(true);
  });

  it("considera fresco un dato dentro de la ventana", () => {
    expect(
      isTrmStale({ verifiedAt: "2026-12-05T15:00:00.000Z", now, maxAgeHours: 6 }),
    ).toBe(false);
  });

  it("considera vencido un dato fuera de la ventana", () => {
    expect(
      isTrmStale({ verifiedAt: "2026-12-05T06:00:00.000Z", now, maxAgeHours: 6 }),
    ).toBe(true);
  });

  it("respeta la ventana configurable", () => {
    const verifiedAt = "2026-12-05T15:00:00.000Z";
    expect(isTrmStale({ verifiedAt, now, maxAgeHours: 1 })).toBe(true);
    expect(isTrmStale({ verifiedAt, now, maxAgeHours: 12 })).toBe(false);
  });

  it("no fuerza consultas ante fechas futuras (reloj adelantado)", () => {
    expect(
      isTrmStale({ verifiedAt: "2026-12-06T00:00:00.000Z", now, maxAgeHours: 6 }),
    ).toBe(false);
  });

  it("trata fechas inválidas como vencidas", () => {
    expect(isTrmStale({ verifiedAt: "no-es-fecha", now })).toBe(true);
  });
});

describe("trmQueryUrl", () => {
  it("pide la fila más reciente del dataset oficial", () => {
    const url = trmQueryUrl();
    expect(url).toContain("datos.gov.co");
    expect(url).toContain("ceyp-9c7c.json");
    expect(url).toContain("$limit=1");
    expect(url).toContain("DESC");
  });
});
