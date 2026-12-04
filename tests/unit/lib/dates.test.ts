import { describe, expect, it } from "vitest";

import {
  addBusinessDays,
  addDays,
  addMonths,
  ageInYears,
  businessDaysBetween,
  civilToISO,
  colombiaHolidays,
  diffDays,
  diffMonthsAndDays,
  easterSunday,
  isBusinessDay,
  isoToCivil,
  nextMonday,
  semesterOf,
} from "@/lib/dates";

const iso = (year: number, month: number, day: number) => ({ year, month, day });

describe("fechas civiles", () => {
  it("convierte entre ISO y fecha civil", () => {
    expect(civilToISO(iso(2026, 12, 3))).toBe("2026-12-03");
    expect(isoToCivil("2026-12-03")).toEqual(iso(2026, 12, 3));
  });

  it("suma días y meses respetando fin de mes", () => {
    expect(civilToISO(addDays(iso(2026, 12, 31), 1))).toBe("2027-01-01");
    expect(civilToISO(addMonths(iso(2024, 1, 31), 1))).toBe("2024-02-29");
    expect(civilToISO(addMonths(iso(2025, 1, 31), 1))).toBe("2025-02-28");
    expect(civilToISO(addMonths(iso(2026, 3, 31), -1))).toBe("2026-02-28");
  });

  it("calcula diferencias y edades", () => {
    expect(diffDays(iso(2026, 1, 1), iso(2026, 1, 31))).toBe(30);
    expect(diffMonthsAndDays(iso(2025, 3, 15), iso(2026, 5, 20))).toEqual({
      months: 14,
      days: 5,
    });
    expect(ageInYears(iso(2000, 2, 29), iso(2026, 12, 3))).toBe(26);
    expect(ageInYears(iso(2000, 2, 29), iso(2026, 2, 28))).toBe(25);
  });

  it("identifica el semestre", () => {
    expect(semesterOf(iso(2026, 6, 30))).toEqual({ year: 2026, semester: 1 });
    expect(semesterOf(iso(2026, 7, 1))).toEqual({ year: 2026, semester: 2 });
  });
});

describe("Pascua y festivos de Colombia", () => {
  it("calcula el domingo de Pascua", () => {
    expect(civilToISO(easterSunday(2024))).toBe("2024-03-31");
    expect(civilToISO(easterSunday(2025))).toBe("2025-04-20");
    expect(civilToISO(easterSunday(2026))).toBe("2026-04-05");
    expect(civilToISO(easterSunday(2027))).toBe("2027-03-28");
  });

  it("reproduce los festivos de 2025 (Ley 51 de 1983)", () => {
    const holidays = colombiaHolidays(2025).map(civilToISO);
    expect(holidays).toEqual([
      "2025-01-01",
      "2025-01-06",
      "2025-03-24",
      "2025-04-17",
      "2025-04-18",
      "2025-05-01",
      "2025-06-02",
      "2025-06-23",
      "2025-06-30",
      "2025-07-20",
      "2025-08-07",
      "2025-08-18",
      "2025-10-13",
      "2025-11-03",
      "2025-11-17",
      "2025-12-08",
      "2025-12-25",
    ]);
  });

  it("reproduce los festivos de 2026", () => {
    const holidays = colombiaHolidays(2026).map(civilToISO);
    expect(holidays).toEqual([
      "2026-01-01",
      "2026-01-12",
      "2026-03-23",
      "2026-04-02",
      "2026-04-03",
      "2026-05-01",
      "2026-05-18",
      "2026-06-08",
      "2026-06-15",
      "2026-06-29",
      "2026-07-20",
      "2026-08-07",
      "2026-08-17",
      "2026-10-12",
      "2026-11-02",
      "2026-11-16",
      "2026-12-08",
      "2026-12-25",
    ]);
  });

  it("no marca todos los días como hábiles ni como festivos", () => {
    expect(isBusinessDay(iso(2026, 12, 25))).toBe(false); // Navidad
    expect(isBusinessDay(iso(2026, 12, 27))).toBe(false); // Domingo
    expect(isBusinessDay(iso(2026, 12, 26))).toBe(true); // Sábado hábil
  });

  it("traslada al lunes siguiente (Ley Emiliani)", () => {
    // 19 de marzo de 2025 fue miércoles → se celebra el lunes 24.
    expect(civilToISO(nextMonday(iso(2025, 3, 19)))).toBe("2025-03-24");
    expect(civilToISO(nextMonday(iso(2025, 1, 6)))).toBe("2025-01-06");
  });
});

describe("días hábiles", () => {
  it("cuenta días hábiles en un rango", () => {
    // Enero 2026: 31 días, 4 domingos y 2 festivos (1 y 12 de enero) → 25 hábiles.
    expect(businessDaysBetween(iso(2026, 1, 1), iso(2026, 2, 1))).toBe(25);
    // Del 21 al 28 de diciembre (ambos incluidos): 7 días − domingo 27 − festivo 25 = 5…
    // más el lunes 21 y el sábado 26 hábiles: 21, 22, 23, 24, 26 y 28 = 6.
    expect(businessDaysBetween(iso(2026, 12, 21), iso(2026, 12, 29))).toBe(6);
  });

  it("suma días hábiles", () => {
    expect(civilToISO(addBusinessDays(iso(2026, 12, 23), 5))).toBe("2026-12-30");
    // El sábado es hábil en Colombia: desde el lunes 28 el día hábil anterior es el sábado 26.
    expect(civilToISO(addBusinessDays(iso(2026, 12, 28), -1))).toBe("2026-12-26");
  });

  it("devuelve 0 en rangos invertidos", () => {
    expect(businessDaysBetween(iso(2026, 2, 1), iso(2026, 1, 1))).toBe(0);
  });
});
