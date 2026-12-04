/**
 * Redirecciones administrables (tabla `Redirect`) con lógica pura y testeable.
 *
 * Reglas de seguridad y SEO:
 * - Solo se aceptan rutas internas. Un destino externo o protocol-relative se
 *   descarta: evita *open redirect* si un editor escribe una URL completa.
 * - La clave de coincidencia se normaliza (sin query/hash, sin doble barra, sin
 *   barra final), de modo que `/promo/` y `/promo?utm=x` caen en la misma fila.
 * - Se prohíben las redirecciones desde rutas reservadas (`/admin`, `/api`,
 *   autenticación, búsqueda y assets internos): esas rutas tienen su propia
 *   lógica en `proxy.ts` y no deben secuestrarse desde el panel.
 * - Anti-bucle: se descartan orígenes y destinos iguales, se sigue un máximo de
 *   `MAX_REDIRECT_HOPS` saltos, se detecta cualquier ciclo y, si la cadena
 *   continúa más allá del límite, no se redirige.
 * - La lectura de la base de datos está cacheada en memoria con TTL y
 *   *stale-on-error*: si PostgreSQL falla, el sitio sigue sirviendo (con las
 *   redirecciones que ya estuvieran cacheadas o sin ninguna).
 */

export const MAX_REDIRECT_HOPS = 3;

const REDIRECT_PATH_MAX_LENGTH = 500;

/** Rutas que nunca se resuelven contra `Redirect` (lógica propia del sitio). */
const RESERVED_REDIRECT_PREFIXES = [
  "/_next",
  "/api",
  "/admin",
  "/login",
  "/recuperar-contrasena",
  "/restablecer-contrasena",
  "/buscar",
  "/storage",
] as const;

export type RedirectRow = {
  fromPath: string;
  toPath: string;
  type: string;
};

export type RedirectRule = {
  fromPath: string;
  toPath: string;
  statusCode: 301 | 302;
};

export type RedirectResolution = {
  destination: string;
  statusCode: 301 | 302;
  hops: number;
};

/**
 * Normaliza una ruta de redirección. Devuelve `null` si es externa, relativa
 * al protocolo, contiene caracteres de control/espacios o supera el límite.
 */
export function normalizeRedirectPath(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const raw = value.trim();
  if (!raw || raw.length > REDIRECT_PATH_MAX_LENGTH) return null;

  // `https://…`, `mailto:…` o `//otro-dominio` no son rutas internas.
  if (raw.startsWith("//")) return null;
  if (/^[a-z][a-z0-9+.-]*:/i.test(raw)) return null;

  const withoutQuery = raw.split(/[?#]/, 1)[0] ?? "";
  const leading = withoutQuery.startsWith("/") ? withoutQuery : `/${withoutQuery}`;
  const collapsed = leading.replace(/\/{2,}/g, "/");

  if (/[\u0000-\u001f\u007f\s]/.test(collapsed)) return null;
  if (collapsed.split("/").includes("..")) return null;

  if (collapsed === "/") return "/";
  const trimmed = collapsed.replace(/\/+$/, "");
  return trimmed === "" ? "/" : trimmed;
}

export function isReservedRedirectPath(path: string): boolean {
  const normalized = normalizeRedirectPath(path);
  if (!normalized) return true;
  return RESERVED_REDIRECT_PREFIXES.some(
    (prefix) => normalized === prefix || normalized.startsWith(`${prefix}/`),
  );
}

/** Convierte una fila de Prisma en regla segura; devuelve `null` si no aplica. */
export function toRedirectRule(row: RedirectRow): RedirectRule | null {
  const fromPath = normalizeRedirectPath(row.fromPath);
  const toPath = normalizeRedirectPath(row.toPath);
  if (!fromPath || !toPath) return null;
  // La home no se redirige desde la base: un error de configuración dejaría el
  // sitio inaccesible.
  if (fromPath === "/") return null;
  if (fromPath === toPath) return null;
  if (isReservedRedirectPath(fromPath)) return null;

  const statusCode: 301 | 302 =
    row.type === "TEMPORARY_302" ? 302 : 301;

  return { fromPath, toPath, statusCode };
}

/** Mapa `fromPath normalizado → regla`. La primera fila válida gana. */
export function buildRedirectMap(
  rows: readonly RedirectRow[],
): Map<string, RedirectRule> {
  const map = new Map<string, RedirectRule>();
  for (const row of rows) {
    const rule = toRedirectRule(row);
    if (!rule) continue;
    if (map.has(rule.fromPath)) continue;
    map.set(rule.fromPath, rule);
  }
  return map;
}

export function resolveRedirect(
  path: string,
  redirects: ReadonlyMap<string, RedirectRule>,
): RedirectResolution | null {
  const start = normalizeRedirectPath(path);
  if (!start) return null;
  if (isReservedRedirectPath(start)) return null;

  const visited = new Set<string>([start]);
  let current = start;
  let statusCode: 301 | 302 = 301;
  let hops = 0;

  while (hops < MAX_REDIRECT_HOPS) {
    const rule = redirects.get(current);
    if (!rule) break;
    if (visited.has(rule.toPath)) return null; // ciclo
    visited.add(rule.toPath);
    current = rule.toPath;
    statusCode = rule.statusCode;
    hops += 1;
  }

  if (hops === 0 || current === start) return null;
  // Cadena más larga que el límite: mejor no redirigir que encadenar saltos.
  if (hops >= MAX_REDIRECT_HOPS && redirects.has(current)) return null;

  return { destination: current, statusCode, hops };
}

export type RedirectStoreOptions = {
  /** TTL de una lectura correcta. */
  ttlMs?: number;
  /** TTL del resultado vacío/stale tras un error. */
  failureTtlMs?: number;
  /** Tiempo máximo de espera de la consulta; pasado el cual se sigue sin ella. */
  timeoutMs?: number;
  /** Reloj inyectable para pruebas. */
  now?: () => number;
  /** Notificación de error (el llamador decide cómo registrar). */
  onError?: (error: unknown) => void;
};

export type RedirectStore = {
  getMap: () => Promise<Map<string, RedirectRule>>;
  invalidate: () => void;
};

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) return promise;
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error("Tiempo de espera agotado al leer redirecciones"));
    }, timeoutMs);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

/**
 * Almacén con caché en memoria. Se usa en `proxy.ts` porque en Proxy las APIs
 * de caché de Next (`unstable_cache`, `fetch` con `revalidate`) no aplican; la
 * guía oficial recomienda un almacén propio para redirecciones a escala.
 */
export function createRedirectStore(
  loader: () => Promise<readonly RedirectRow[]>,
  options: RedirectStoreOptions = {},
): RedirectStore {
  const ttlMs = options.ttlMs ?? 60_000;
  const failureTtlMs = options.failureTtlMs ?? 15_000;
  const timeoutMs = options.timeoutMs ?? 750;
  const clock = options.now ?? (() => Date.now());

  let cache: { map: Map<string, RedirectRule>; loadedAt: number; ok: boolean } | null =
    null;
  let inflight: Promise<Map<string, RedirectRule>> | null = null;

  async function loadMap(): Promise<Map<string, RedirectRule>> {
    return withTimeout(Promise.resolve().then(loader), timeoutMs).then(
      buildRedirectMap,
    );
  }

  return {
    async getMap() {
      const now = clock();
      if (cache) {
        const ttl = cache.ok ? ttlMs : failureTtlMs;
        if (now - cache.loadedAt < ttl) return cache.map;
      }

      if (inflight) return inflight;

      inflight = loadMap()
        .then((map) => {
          cache = { map, loadedAt: clock(), ok: true };
          return map;
        })
        .catch((error: unknown) => {
          options.onError?.(error);
          const stale = cache?.map ?? new Map<string, RedirectRule>();
          cache = { map: stale, loadedAt: clock(), ok: false };
          return stale;
        })
        .finally(() => {
          inflight = null;
        });

      return inflight;
    },

    invalidate() {
      cache = null;
    },
  };
}

/** Resuelve una ruta contra un almacén, sin lanzar nunca. */
export async function resolveRedirectFromStore(
  store: RedirectStore,
  pathname: string,
): Promise<RedirectResolution | null> {
  if (isReservedRedirectPath(pathname)) return null;
  try {
    return resolveRedirect(pathname, await store.getMap());
  } catch {
    return null;
  }
}
