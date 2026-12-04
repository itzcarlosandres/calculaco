import { describe, expect, it } from "vitest";

import { isoToCivil } from "@/lib/dates";

import { computeAge, edadCalculator } from "@/calculators/general/edad";

import { testContext } from "./helpers";

describe("calculadora de edad", () => {
  it("calcula años, meses y días con un nacimiento bisiesto (29 de febrero)", () => {
    const resultado = computeAge(
      isoToCivil("2000-02-29"),
      isoToCivil("2026-12-03"),
    );

    expect(resultado).toMatchObject({
      years: 26,
      months: 9,
      days: 4,
      totalMonths: 321,
      totalDays: 9774,
      totalWeeks: 1396,
    });
    expect(resultado.nextBirthdays).toHaveLength(3);
    // 2027 no es bisiesto: el aniversario se ajusta al 28 de febrero.
    expect(resultado.nextBirthdays[0]).toMatchObject({
      iso: "2027-02-28",
      age: 27,
      daysUntil: 87,
    });
    // 2028 sí es bisiesto: vuelve el 29 de febrero.
    expect(resultado.nextBirthdays[1]?.iso).toBe("2028-02-29");
  });

  it("calcula la edad de una persona no bisiesta sin redondear meses", () => {
    const resultado = computeAge(
      isoToCivil("1990-05-15"),
      isoToCivil("2026-12-03"),
    );

    expect(resultado.years).toBe(36);
    expect(resultado.months).toBe(6);
    expect(resultado.days).toBe(18);
    expect(resultado.totalMonths).toBe(438);
    expect(resultado.totalDays).toBe(13351);
    expect(resultado.nextBirthdays[0]?.iso).toBe("2027-05-15");
  });

  it("el día del cumpleaños la edad está cumplida y los días adicionales son cero", () => {
    const resultado = computeAge(
      isoToCivil("2000-05-15"),
      isoToCivil("2026-05-15"),
    );

    expect(resultado).toMatchObject({ years: 26, months: 0, days: 0 });
    expect(resultado.nextBirthdays[0]?.iso).toBe("2027-05-15");
  });

  it("usa la fecha de referencia del contexto cuando el campo está vacío", () => {
    const resultado = edadCalculator.calculate(
      { fechaNacimiento: "1990-05-15" },
      testContext("2026-12-03"),
    );

    expect(resultado.headline[0]?.value).toBe("36 años, 6 meses y 18 días");
    expect(resultado.headline[1]?.value).toBe(13351);
    expect(resultado.headline[2]?.value).toBe("15 de mayo de 2027");
    expect(resultado.warnings).toHaveLength(0);
  });

  it("informa el próximo cumpleaños de un nacimiento bisiesto", () => {
    const resultado = edadCalculator.calculate(
      { fechaNacimiento: "2000-02-29", fechaReferencia: "2026-12-03" },
      testContext(),
    );

    expect(resultado.headline[0]?.value).toBe("26 años, 9 meses y 4 días");
    expect(resultado.headline[2]?.value).toBe("28 de febrero de 2027");
    expect(resultado.headline[2]?.hint).toBe("En 87 días");
  });

  it("no calcula si la referencia es anterior al nacimiento", () => {
    const resultado = edadCalculator.calculate(
      { fechaNacimiento: "2000-02-29", fechaReferencia: "1999-12-31" },
      testContext(),
    );

    expect(resultado.headline).toHaveLength(0);
    expect(resultado.warnings[0]?.severity).toBe("danger");
    expect(resultado.warnings[0]?.message).toContain("anterior");
  });

  it("valida fechas reales en el esquema", () => {
    const { schema } = edadCalculator;

    expect(schema.safeParse({ fechaNacimiento: "2026-02-30" }).success).toBe(
      false,
    );
    expect(schema.safeParse({ fechaNacimiento: "1990-13-01" }).success).toBe(
      false,
    );
    expect(schema.safeParse({ fechaNacimiento: "15/05/1990" }).success).toBe(
      false,
    );
    expect(schema.safeParse({ fechaNacimiento: "2024-02-29" }).success).toBe(
      true,
    );
    expect(
      schema.safeParse({
        fechaNacimiento: "1990-05-15",
        fechaReferencia: "",
      }).success,
    ).toBe(true);
  });
});
