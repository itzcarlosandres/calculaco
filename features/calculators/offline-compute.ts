import type { LegalParameterSnapshot } from "@/types/legal-parameters";

/**
 * Cálculo local para el modo sin conexión.
 *
 * El servidor es la vía principal (resuelve parámetros frescos y registra el
 * uso), pero cuando la red falla y el usuario ya visitó la calculadora, el
 * snapshot de parámetros está disponible en la página cacheada: el motor puro se
 * ejecuta en el dispositivo y el resultado sigue siendo correcto y verificable.
 *
 * Se importa de forma dinámica desde el navegador, así que este módulo y el
 * registro de motores viajan en un chunk separado que solo se descarga si hace
 * falta.
 */

export type OfflineExecuted =
  | Awaited<ReturnType<typeof import("./execute").executeCalculator>>
  | null;

export async function computeOffline(options: {
  slug: string;
  values: Record<string, string>;
  snapshot: LegalParameterSnapshot;
}): Promise<OfflineExecuted> {
  const [{ getCalculatorBySlug }, { executeCalculator }] = await Promise.all([
    import("@/calculators/registry"),
    import("./execute"),
  ]);

  const definition = getCalculatorBySlug(options.slug);
  if (!definition) return null;

  return executeCalculator({
    definition,
    rawValues: options.values,
    snapshot: options.snapshot,
  });
}
