/**
 * Limitador de tasa en memoria (ventana deslizante).
 *
 * Limitación conocida (docs/SECURITY.md): en un despliegue con varias
 * instancias el límite es por proceso. Para una sola instancia (Docker Compose,
 * VPS) es suficiente; si se escala horizontalmente, sustituir el almacén por
 * PostgreSQL/Redis sin cambiar la interfaz.
 */

type Bucket = { timestamps: number[] };

const buckets = new Map<string, Bucket>();
const MAX_TRACKED_KEYS = 10_000;

export type RateLimitOptions = {
  /** Número máximo de eventos permitidos en la ventana. */
  limit: number;
  /** Tamaño de la ventana en milisegundos. */
  windowMs: number;
};

export type RateLimitResult = {
  ok: boolean;
  remaining: number;
  retryAfterMs: number;
  resetAt: number;
};

function prune(key: string, now: number, windowMs: number): number[] {
  const bucket = buckets.get(key);
  if (!bucket) return [];
  const fresh = bucket.timestamps.filter((timestamp) => now - timestamp < windowMs);
  if (fresh.length === 0) {
    buckets.delete(key);
    return [];
  }
  bucket.timestamps = fresh;
  return fresh;
}

function evictIfNeeded(): void {
  if (buckets.size <= MAX_TRACKED_KEYS) return;
  const now = Date.now();
  for (const [key, bucket] of buckets) {
    if (bucket.timestamps.every((timestamp) => now - timestamp > 60 * 60 * 1000)) {
      buckets.delete(key);
    }
  }
}

export function rateLimit(key: string, options: RateLimitOptions): RateLimitResult {
  const now = Date.now();
  const { limit, windowMs } = options;

  evictIfNeeded();

  const timestamps = prune(key, now, windowMs);
  const allowed = timestamps.length < limit;

  if (allowed) {
    timestamps.push(now);
    buckets.set(key, { timestamps });
  }

  const oldest = timestamps[0] ?? now;
  const resetAt = oldest + windowMs;
  const retryAfterMs = allowed ? 0 : Math.max(0, resetAt - now);

  return {
    ok: allowed,
    remaining: Math.max(0, limit - timestamps.length),
    retryAfterMs,
    resetAt,
  };
}

/** Reinicia un cubo (pruebas y desbloqueo administrativo). */
export function resetRateLimit(key: string): void {
  buckets.delete(key);
}

/** Limpia todos los cubos (pruebas). */
export function resetAllRateLimits(): void {
  buckets.clear();
}

/** Presets usados por la aplicación. */
export const RATE_LIMITS = {
  login: { limit: 8, windowMs: 15 * 60 * 1000 },
  twoFactor: { limit: 6, windowMs: 10 * 60 * 1000 },
  passwordReset: { limit: 5, windowMs: 60 * 60 * 1000 },
  contact: { limit: 5, windowMs: 60 * 60 * 1000 },
  search: { limit: 60, windowMs: 60 * 1000 },
  analytics: { limit: 120, windowMs: 60 * 1000 },
  aiGenerate: { limit: 10, windowMs: 60 * 60 * 1000 },
} as const satisfies Record<string, RateLimitOptions>;
