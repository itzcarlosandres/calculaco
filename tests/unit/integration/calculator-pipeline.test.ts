import "dotenv/config";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { getCalculatorBySlug } from "@/calculators/registry";
import { executeCalculator } from "@/features/calculators/execute";
import { buildDefaultValues } from "@/features/calculators/defaults";
import { disconnectPrisma, prisma } from "@/lib/db";
import { getLegalParameterSnapshot } from "@/services/legal-parameters.service";

/**
 * Prueba de integración del recorrido real:
 * PostgreSQL (parámetros legales) → snapshot → motor puro → resultado.
 *
 * Se salta automáticamente si no hay base de datos disponible (por ejemplo en un
 * entorno sin PostgreSQL), y lo reporta para no dar un falso verde.
 */

let databaseAvailable = false;

beforeAll(async () => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    databaseAvailable = true;
  } catch {
    databaseAvailable = false;
  }
}, 20_000);

afterAll(async () => {
  await disconnectPrisma();
});

async function run(slug: string, asOf: string) {
  const definition = getCalculatorBySlug(slug);
  if (!definition) throw new Error(`Calculadora no registrada: ${slug}`);
  const snapshot = await getLegalParameterSnapshot(asOf);
  return executeCalculator({
    definition,
    rawValues: buildDefaultValues(definition.fields),
    snapshot,
  });
}

describe.skipIf(!process.env.DATABASE_URL)("integración calculadoras ↔ parámetros legales", () => {
  it("tiene la base de datos disponible", () => {
    expect(databaseAvailable).toBe(true);
  });

  it("resuelve parámetros verificados para 2026", async () => {
    const snapshot = await getLegalParameterSnapshot("2026-12-03");

    expect(snapshot.periodLabel).toBe("2026");
    expect(snapshot.values["smmlv"]?.status).toBe("VERIFIED");
    expect(snapshot.values["smmlv"]?.value).toBeGreaterThan(0);
    expect(snapshot.values["uvt"]?.status).toBe("VERIFIED");
    expect(snapshot.values["iva-general"]?.value).toBe(19);
    // Cada valor verificado debe traer fuente y referencia normativa.
    for (const key of ["smmlv", "uvt", "iva-general"] as const) {
      const parameter = snapshot.values[key];
      expect(parameter?.sourceUrl, key).toBeTruthy();
      expect(parameter?.normativeRef, key).toBeTruthy();
    }
  });

  it("calcula IVA con la tarifa oficial y muestra la fuente", async () => {
    const executed = await run("iva", "2026-12-03");
    expect(executed.ok).toBe(true);
    if (!executed.ok) return;

    expect(executed.result.blocked).toBeUndefined();
    const total = executed.result.headline.find((metric) => metric.label === "Total con IVA");
    expect(total?.value).toBe(119_000);
    expect(executed.parameterSources.some((source) => source.key === "iva-general")).toBe(true);
  });

  it("convierte UVT a pesos para 2026", async () => {
    const executed = await run("uvt-a-pesos", "2026-12-03");
    expect(executed.ok).toBe(true);
    if (!executed.ok) return;
    expect(executed.result.blocked).toBeUndefined();
    expect(executed.result.headline[0]?.value).toBeGreaterThan(0);
  });

  it("se bloquea honestamente con la UVT de 2024 (pendiente de verificación)", async () => {
    const executed = await run("uvt-a-pesos", "2024-12-31");
    expect(executed.ok).toBe(true);
    if (!executed.ok) return;

    expect(executed.result.blocked).toBeDefined();
    expect(executed.result.blocked?.missingParams).toContain("uvt");
    expect(executed.result.headline).toHaveLength(0);
  });

  it("la liquidación laboral deja de bloquearse ahora que los intereses están verificados", async () => {
    const definition = getCalculatorBySlug("liquidacion-laboral");
    expect(definition).toBeTruthy();
    if (!definition) return;

    const snapshot = await getLegalParameterSnapshot("2026-12-03");
    const executed = executeCalculator({
      definition,
      rawValues: {
        salarioMensual: "3000000",
        fechaIngreso: "2024-01-15",
        fechaRetiro: "2026-12-03",
        tipoContrato: "indefinido",
        motivo: "renuncia",
        recibeAuxilioTransporte: "no",
      },
      snapshot,
    });

    expect(executed.ok).toBe(true);
    if (!executed.ok) return;

    expect(executed.result.blocked).toBeUndefined();
    expect(executed.result.headline.length).toBeGreaterThan(0);
  });

  it("la retención en la fuente sigue bloqueada por falta de tabla verificada", async () => {
    const executed = await run("retencion-en-la-fuente", "2026-12-03");
    expect(executed.ok).toBe(true);
    if (!executed.ok) return;

    expect(executed.result.blocked).toBeDefined();
  });

  it("todas las calculadoras publicadas se ejecutan sin lanzar excepciones", async () => {
    const snapshot = await getLegalParameterSnapshot("2026-12-03");
    const { ALL_CALCULATORS } = await import("@/calculators/registry");

    const failures: string[] = [];
    for (const definition of ALL_CALCULATORS) {
      try {
        const executed = executeCalculator({
          definition,
          rawValues: buildDefaultValues(definition.fields),
          snapshot,
        });

        // Un formulario con campos de fecha vacíos puede no pasar el esquema:
        // es correcto (la página muestra «completa los datos»). Lo que nunca debe
        // ocurrir es una excepción o un resultado no finito.
        if (!executed.ok) {
          if (executed.error !== "invalid-input") {
            failures.push(`${definition.slug}: ${executed.error}`);
          }
          continue;
        }

        for (const metric of executed.result.headline) {
          if (typeof metric.value === "number" && !Number.isFinite(metric.value)) {
            failures.push(`${definition.slug}: cifra no finita`);
          }
        }
        if (!executed.result.blocked && executed.result.headline.length === 0) {
          failures.push(`${definition.slug}: sin cifras ni bloqueo`);
        }
      } catch (error) {
        failures.push(
          `${definition.slug}: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }

    expect(failures).toEqual([]);
  });
});
