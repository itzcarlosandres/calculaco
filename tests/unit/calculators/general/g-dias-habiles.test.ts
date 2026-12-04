import { describe, expect, it } from "vitest";

import { civilToISO, isoToCivil } from "@/lib/dates";

import {
  countBusinessDays,
  diasHabilesCalculator,
  shiftBusinessDays,
} from "@/calculators/general/dias-habiles";

import { testContext } from "./helpers";

describe("días hábiles", () => {
  it("cuenta días hábiles descontando el festivo de Reyes en medio", () => {
    expect(
      countBusinessDays(isoToCivil("2026-01-01"), isoToCivil("2026-01-31")),
    ).toBe(24);
  });

  it("cuenta días hábiles con el festivo de Navidad en medio", () => {
    // 21, 22, 23, 24 y 26 de diciembre; el 25 es festivo y el 27 es domingo.
    expect(
      countBusinessDays(isoToCivil("2026-12-21"), isoToCivil("2026-12-28")),
    ).toBe(5);
  });

  it("suma 5 días hábiles saltando la Navidad y el domingo", () => {
    const resultado = shiftBusinessDays(isoToCivil("2026-12-23"), 5);
    expect(civilToISO(resultado)).toBe("2026-12-30");
  });

  it("resta días hábiles con número negativo", () => {
    const resultado = shiftBusinessDays(isoToCivil("2026-12-31"), -2);
    expect(civilToISO(resultado)).toBe("2026-12-29");
  });

  it("sumar cero días hábiles no desplaza la fecha y lo advierte", () => {
    const resultado = diasHabilesCalculator.calculate(
      { modo: "sumar", fechaInicio: "2026-12-23", dias: 0 },
      testContext(),
    );

    expect(resultado.headline[0]?.value).toBe("23 de diciembre de 2026");
    expect(resultado.warnings[0]?.severity).toBe("info");
  });

  it("expone la fecha resultante al sumar días hábiles", () => {
    const resultado = diasHabilesCalculator.calculate(
      { modo: "sumar", fechaInicio: "2026-12-23", dias: 5 },
      testContext(),
    );

    expect(resultado.headline[0]?.value).toBe("30 de diciembre de 2026");
    expect(resultado.headline[0]?.hint).toContain("2026-12-30");
    expect(resultado.headline[1]?.value).toBe(5);
    expect(resultado.headline[2]?.value).toBe(7);
    expect(resultado.breakdown[2]?.value).toBe(
      "30 de diciembre de 2026 (2026-12-30)",
    );
  });

  it("cuenta el intervalo [inicial, final) y lo documenta", () => {
    const resultado = diasHabilesCalculator.calculate(
      { modo: "contar", fechaInicio: "2026-12-21", fechaFin: "2026-12-28" },
      testContext(),
    );

    expect(resultado.headline[0]?.value).toBe(5);
    expect(resultado.headline[1]?.value).toBe(7);
    expect(resultado.headline[2]?.value).toBe(2);
    expect(resultado.notes.join(" ")).toContain("fecha final no se cuenta");
  });

  it("exige la fecha final para contar y los días para sumar", () => {
    const sinFechaFin = diasHabilesCalculator.calculate(
      { modo: "contar", fechaInicio: "2026-12-21" },
      testContext(),
    );
    const sinDias = diasHabilesCalculator.calculate(
      { modo: "sumar", fechaInicio: "2026-12-21" },
      testContext(),
    );

    expect(sinFechaFin.warnings[0]?.severity).toBe("danger");
    expect(sinFechaFin.headline).toHaveLength(0);
    expect(sinDias.warnings[0]?.severity).toBe("danger");
    expect(sinDias.headline).toHaveLength(0);
  });

  it("advierte si el intervalo de conteo está invertido", () => {
    const resultado = diasHabilesCalculator.calculate(
      { modo: "contar", fechaInicio: "2026-12-31", fechaFin: "2026-12-01" },
      testContext(),
    );

    expect(resultado.headline).toHaveLength(0);
    expect(resultado.warnings[0]?.severity).toBe("danger");
  });

  it("valida los días como entero dentro del rango", () => {
    const { schema } = diasHabilesCalculator;

    expect(
      schema.safeParse({
        modo: "sumar",
        fechaInicio: "2026-12-21",
        dias: 20000,
      }).success,
    ).toBe(false);
    expect(
      schema.safeParse({
        modo: "sumar",
        fechaInicio: "2026-12-21",
        dias: "abc",
      }).success,
    ).toBe(false);
    expect(
      schema.safeParse({
        modo: "sumar",
        fechaInicio: "2026-12-21",
        dias: "-3",
      }).success,
    ).toBe(true);
  });
});
