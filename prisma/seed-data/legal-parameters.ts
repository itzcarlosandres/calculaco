import type { SeedLegalParameter } from "./types";

/**
 * Puente entre el seed y los datos verificados de parámetros legales.
 *
 * El archivo `legal-parameters.data.ts` lo produce la investigación de fuentes
 * oficiales (ver docs/LEGAL-PARAMS.md). Mientras no exista, el seed no inserta
 * valores: las calculadoras que dependan de ellos se muestran bloqueadas, que es
 * el comportamiento correcto cuando no hay dato verificado.
 *
 * La ruta se resuelve de forma dinámica a propósito: el proyecto debe compilar y
 * arrancar aunque la investigación aún no haya entregado el archivo.
 */

export async function loadLegalParameterSeeds(): Promise<SeedLegalParameter[]> {
  const specifier = "./legal-parameters.data";
  try {
    const module = (await import(/* webpackIgnore: true */ specifier)) as {
      legalParameters?: SeedLegalParameter[];
    };
    return module.legalParameters ?? [];
  } catch {
    return [];
  }
}
