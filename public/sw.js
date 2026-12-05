/**
 * Service Worker de CalculaCO (PWA + uso sin conexión).
 *
 * Estrategias:
 * - `/_next/static/*`, iconos y fuentes → cache-first (inmutables, con hash).
 * - Navegaciones → red primero con límite de 6 s; si falla, se sirve la página
 *   cacheada o `/offline`.
 * - Resto de recursos propios → stale-while-revalidate.
 * - `/api/*`, `/admin/*`, `/login*`, Server Actions (POST) → nunca se cachean.
 *
 * Las páginas visitadas incluyen el snapshot de parámetros legales, por lo que
 * una calculadora ya abierta puede seguir calculando sin red: el motor es
 * determinista y se ejecuta en el cliente como respaldo.
 */

const VERSION = "calculaco-v2";
const STATIC_CACHE = `${VERSION}-static`;
const PAGE_CACHE = `${VERSION}-pages`;
const OFFLINE_URL = "/offline";

const PRECACHE_URLS = [
  OFFLINE_URL,
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) =>
        Promise.all(
          PRECACHE_URLS.map((url) =>
            cache.add(new Request(url, { cache: "reload" })).catch(() => undefined),
          ),
        ),
      )
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => !key.startsWith(VERSION))
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

function isCacheableAsset(url) {
  return (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    /\.(?:png|jpg|jpeg|webp|avif|svg|ico|woff2?|ttf|otf|css)$/.test(url.pathname)
  );
}

function isNeverCached(url) {
  return (
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/admin") ||
    url.pathname.startsWith("/login") ||
    url.pathname.startsWith("/recuperar-contrasena") ||
    url.pathname.startsWith("/restablecer-contrasena")
  );
}

self.addEventListener("fetch", (event) => {
  const request = event.request;

  if (request.method !== "GET") return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  if (url.origin !== self.location.origin) return;
  if (isNeverCached(url)) return;

  // Peticiones RSC (navegación interna de Next): red únicamente.
  if (request.headers.get("RSC") === "1" || url.searchParams.has("_rsc")) return;

  if (isCacheableAsset(url)) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request)
            .then((response) => {
              if (response.ok) {
                const copy = response.clone();
                caches.open(STATIC_CACHE).then((cache) => cache.put(request, copy));
              }
              return response;
            })
            .catch(() => cached),
      ),
    );
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        const cache = await caches.open(PAGE_CACHE);
        try {
          const response = await Promise.race([
            fetch(request),
            new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 6000)),
          ]);

          if (response && response.ok) {
            cache.put(request, response.clone()).catch(() => undefined);
          }
          return response;
        } catch {
          const cached = await cache.match(request);
          if (cached) return cached;
          const offline = await caches.match(OFFLINE_URL);
          return (
            offline ||
            new Response(
              "<!doctype html><meta charset=utf-8><title>Sin conexión</title><p>CalculaCO no puede cargar esta página sin conexión.</p>",
              { status: 503, headers: { "content-type": "text/html; charset=utf-8" } },
            )
          );
        }
      })(),
    );
    return;
  }

  // Resto de recursos propios: stale-while-revalidate.
  event.respondWith(
    caches.open(PAGE_CACHE).then(async (cache) => {
      const cached = await cache.match(request);
      const network = fetch(request)
        .then((response) => {
          if (response.ok) cache.put(request, response.clone()).catch(() => undefined);
          return response;
        })
        .catch(() => cached);
      return cached || network;
    }),
  );
});
