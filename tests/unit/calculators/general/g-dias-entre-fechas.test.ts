import { describe, expect, it } from "vitest";

import { isoToCivil } from "@/lib/dates";

import {
  computeDateDifference,
  diasEntreFechasCalculator,
} from "@/calculators/general/dias-entre-fechas";

import { testContext } from "./helpers";

describe("días entre fechas", () => {
  it("cuenta de forma exclusiva: no incluye la fecha final", () => {
    const resultado = computeDateDifference(
      isoToCivil("2026-12-01"),
      isoToCivil("2026-12-31"),
      "exclusivo",
    );

    expect(resultado).not.toBeNull();
    expect(resultado).toMatchObject({
      calendarDays: 30,
      businessDays: 24,
      weeks: 4,
      weekDays: 2,
      months: 0,
      years: 0,
      remainingMonths: 0,
      remainingDays: 30,
    });
  });

  it("cuenta de forma inclusiva: agrega el día final hábil", () => {
    const resultado = computeDateDifference(
      isoToCivil("2026-12-01"),
      isoToCivil("2026-12-31"),
      "inclusivo",
    );

    expect(resultado).toMatchObject({
      calendarDays: 31,
      businessDays: 25,
      weeks: 4,
      weekDays: 3,
    });
  });

  it("un año calendario completo son 365 días, 12 meses y 1 año", () => {
    const resultado = computeDateDifference(
      isoToCivil("2025-01-01"),
      isoToCivil("2026-01-01"),
      "exclusivo",
    );

    expect(resultado).toMatchObject({
      calendarDays: 365,
      weeks: 52,
      weekDays: 1,
      months: 12,
      years: 1,
      remainingMonths: 0,
      remainingDays: 0,
    });
  });

  it("devuelve null cuando la fecha final es anterior a la inicial", () => {
    expect(
      computeDateDifference(
        isoToCivil("2026-12-31"),
        isoToCivil("2026-12-01"),
        "exclusivo",
      ),
    ).toBeNull();
  });

  it("con fechas iguales: 0 días exclusivo y 1 día inclusivo", () => {
    const exclusivo = diasEntreFechasCalculator.calculate(
      {
        fechaInicio: "2026-12-01",
        fechaFin: "2026-12-01",
        conteo: "exclusivo",
      },
      testContext(),
    );
    const inclusivo = diasEntreFechasCalculator.calculate(
      {
        fechaInicio: "2026-12-01",
        fechaFin: "2026-12-01",
        conteo: "inclusivo",
      },
      testContext(),
    );

    expect(exclusivo.headline[0]?.value).toBe(0);
    expect(exclusivo.headline[1]?.value).toBe(0);
    expect(inclusivo.headline[0]?.value).toBe(1);
    expect(inclusivo.headline[1]?.value).toBe(1);
  });

  it("expone el detalle del intervalo en el resultado", () => {
    const resultado = diasEntreFechasCalculator.calculate(
      {
        fechaInicio: "2026-12-01",
        fechaFin: "2026-12-31",
        conteo: "exclusivo",
      },
      testContext(),
    );

    expect(resultado.headline[0]?.value).toBe(30);
    expect(resultado.headline[1]?.value).toBe(24);
    expect(resultado.headline[2]?.value).toBe(4);
    expect(resultado.breakdown.map((row) => row.label)).toContain(
      "Días hábiles (sin domingos ni festivos)",
    );
    expect(resultado.summary).toContain("30 días calendario");
  });

  it("advierte y no calcula si el intervalo está invertido", () => {
    const resultado = diasEntreFechasCalculator.calculate(
      {
        fechaInicio: "2026-12-31",
        fechaFin: "2026-12-01",
        conteo: "exclusivo",
      },
      testContext(),
    );

    expect(resultado.headline).toHaveLength(0);
    expect(resultado.breakdown).toHaveLength(0);
    expect(resultado.warnings[0]?.severity).toBe("danger");
  });

  it("valida el formato y la existencia de las fechas", () => {
    const { schema } = diasEntreFechasCalculator;

    expect(
      schema.safeParse({
        fechaInicio: "2026-02-29",
        fechaFin: "2026-03-01",
        conteo: "exclusivo",
      }).success,
    ).toBe(false);
    expect(
      schema.safeParse({
        fechaInicio: "2026-01-01",
        fechaFin: "2026-01-31",
        conteo: "otro",
      }).success,
    ).toBe(false);
    expect(
      schema.safeParse({
        fechaInicio: "2026-01-01",
        fechaFin: "2026-01-31",
        conteo: "inclusivo",
      }).success,
    ).toBe(true);
  });
});
