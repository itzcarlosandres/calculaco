import { describe, expect, it } from "vitest";

import {
  colombianHolidayEntries,
  festivosColombianosCalculator,
} from "@/calculators/general/festivos-colombianos";

import { testContext } from "./helpers";

/**
 * Festivos nacionales de Colombia verificados contra el calendario oficial de
 * la Ley 51 de 1983. La lista de 2025 coincide con el calendario publicado
 * (17 días: San Pedro y San Pablo y Sagrado Corazón coinciden el 30 de junio).
 */
const FESTIVOS_2025 = [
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
];

const FESTIVOS_2026 = [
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
];

const NAMES_2026: Record<string, string> = {
  "2026-01-01": "Día de Año Nuevo",
  "2026-01-12": "Día de los Reyes Magos",
  "2026-03-23": "Día de San José",
  "2026-04-02": "Jueves Santo",
  "2026-04-03": "Viernes Santo",
  "2026-05-01": "Día del Trabajo",
  "2026-05-18": "Ascensión del Señor",
  "2026-06-08": "Corpus Christi",
  "2026-06-15": "Sagrado Corazón de Jesús",
  "2026-06-29": "San Pedro y San Pablo",
  "2026-07-20": "Día de la Independencia",
  "2026-08-07": "Batalla de Boyacá",
  "2026-08-17": "Asunción de la Virgen",
  "2026-10-12": "Día de la Raza",
  "2026-11-02": "Todos los Santos",
  "2026-11-16": "Independencia de Cartagena",
  "2026-12-08": "Día de la Inmaculada Concepción",
  "2026-12-25": "Navidad",
};

describe("festivos colombianos", () => {
  it("reproduce exactamente el calendario de 2025", () => {
    expect(colombianHolidayEntries(2025).map((entry) => entry.iso)).toEqual(
      FESTIVOS_2025,
    );
  });

  it("reproduce exactamente el calendario de 2026", () => {
    expect(colombianHolidayEntries(2026).map((entry) => entry.iso)).toEqual(
      FESTIVOS_2026,
    );
  });

  it("asigna el nombre en español a cada festivo de 2026", () => {
    for (const entry of colombianHolidayEntries(2026)) {
      expect(entry.names).toEqual([NAMES_2026[entry.iso]]);
    }
  });

  it("marca los traslados de la Ley Emiliani y las fechas de Semana Santa", () => {
    const byIso = new Map(
      colombianHolidayEntries(2026).map((entry) => [entry.iso, entry]),
    );

    // El 6 de enero de 2026 cae martes: se traslada al lunes 12.
    expect(byIso.get("2026-01-12")?.movedByEmiliani).toBe(true);
    expect(byIso.get("2026-03-23")?.movedByEmiliani).toBe(true);
    expect(byIso.get("2026-08-17")?.movedByEmiliani).toBe(true);
    expect(byIso.get("2026-11-02")?.movedByEmiliani).toBe(true);

    // Jueves y Viernes Santo no se trasladan.
    expect(byIso.get("2026-04-02")?.movedByEmiliani).toBe(false);
    expect(byIso.get("2026-04-03")?.movedByEmiliani).toBe(false);

    // Fijos que ya caen lunes o que no se mueven.
    expect(byIso.get("2026-06-29")?.movedByEmiliani).toBe(false);
    expect(byIso.get("2026-12-08")?.movedByEmiliani).toBe(false);
    expect(byIso.get("2026-12-25")?.movedByEmiliani).toBe(false);
  });

  it("detecta los festivos que caen en fin de semana", () => {
    const weekend2025 = colombianHolidayEntries(2025)
      .filter((entry) => entry.weekend)
      .map((entry) => entry.iso);
    const weekend2026 = colombianHolidayEntries(2026)
      .filter((entry) => entry.weekend)
      .map((entry) => entry.iso);

    expect(weekend2025).toEqual(["2025-07-20"]);
    expect(weekend2026).toEqual([]);
    expect(colombianHolidayEntries(2025)[9]?.weekday).toBe("domingo");
  });

  it("acumula ambos nombres cuando dos festivos coinciden", () => {
    const coincidencia = colombianHolidayEntries(2025).find(
      (entry) => entry.iso === "2025-06-30",
    );

    expect(coincidencia?.names).toEqual([
      "San Pedro y San Pablo",
      "Sagrado Corazón de Jesús",
    ]);
    expect(coincidencia?.movedByEmiliani).toBe(true);
  });

  it("calcula totales, traslados y fines de semana en el resultado", () => {
    const resultado2025 = festivosColombianosCalculator.calculate(
      { anio: 2025 },
      testContext(),
    );
    const resultado2026 = festivosColombianosCalculator.calculate(
      { anio: 2026 },
      testContext(),
    );

    expect(resultado2025.headline[0]?.value).toBe(17);
    expect(resultado2025.headline[1]?.value).toBe(1);
    expect(resultado2025.headline[2]?.value).toBe(8);
    expect(resultado2025.breakdown).toHaveLength(17);

    expect(resultado2026.headline[0]?.value).toBe(18);
    expect(resultado2026.headline[1]?.value).toBe(0);
    expect(resultado2026.headline[2]?.value).toBe(8);
    expect(resultado2026.breakdown).toHaveLength(18);

    expect(resultado2025.notes.join(" ")).toContain("20 de julio de 2025");
    expect(resultado2026.notes.join(" ")).toContain("ningún festivo nacional cae");
  });

  it("valida el rango de años de la Ley 51 de 1983", () => {
    expect(
      festivosColombianosCalculator.schema.safeParse({ anio: 1983 }).success,
    ).toBe(false);
    expect(
      festivosColombianosCalculator.schema.safeParse({ anio: 2101 }).success,
    ).toBe(false);
    expect(
      festivosColombianosCalculator.schema.safeParse({ anio: "2026" }).success,
    ).toBe(true);
    expect(
      festivosColombianosCalculator.schema.safeParse({ anio: 2026.5 }).success,
    ).toBe(false);
  });
});
