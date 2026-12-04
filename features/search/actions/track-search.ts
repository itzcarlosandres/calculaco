"use server";

import { z } from "zod";

import { getRequestContext } from "@/lib/auth/request-context";
import { recordSearch } from "@/services/public/search.service";

/**
 * Server Action que registra una búsqueda interna.
 *
 * - Valida la entrada y limita la longitud.
 * - Aplica rate limit con la IP hasheada (no se guarda la IP).
 * - Nunca registra datos personales: solo consulta, versión normalizada y
 *   número de resultados.
 */
const inputSchema = z.object({
  query: z.string().min(2).max(120),
  resultsCount: z.number().int().min(0).max(10_000),
});

export async function trackSearchAction(input: {
  query: string;
  resultsCount: number;
}): Promise<void> {
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return;

  const context = await getRequestContext();
  await recordSearch(
    {
      query: parsed.data.query,
      normalized: parsed.data.query,
      resultsCount: parsed.data.resultsCount,
    },
    context.ipHash,
  );
}
