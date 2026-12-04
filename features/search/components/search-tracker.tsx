"use client";

import { useEffect, useRef } from "react";

import { trackSearchAction } from "@/features/search/actions/track-search";

/**
 * Registra la búsqueda en `SearchLog` sin bloquear el render.
 *
 * Se hace desde el cliente para que el Server Action pueda aplicar rate limit
 * con la IP de la petición (hasheada en memoria y nunca persistida). Si el
 * visitante no ejecuta JavaScript, la búsqueda funciona igual: solo no se
 * registra la métrica. No se envía ningún otro dato.
 */
export function SearchTracker({
  query,
  resultsCount,
}: {
  query: string;
  resultsCount: number;
}) {
  const sent = useRef(false);

  useEffect(() => {
    if (sent.current) return;
    sent.current = true;

    void trackSearchAction({ query, resultsCount }).catch(() => {
      // La analítica interna nunca debe afectar la experiencia de búsqueda.
    });
  }, [query, resultsCount]);

  return null;
}
